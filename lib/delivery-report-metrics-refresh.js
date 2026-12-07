/**
 * Re-fetch public engagement (views/likes/…) for social proof URLs on delivery reports.
 */

import { db } from "@/lib/prisma";
import {
  detectSocialPlatform,
  extractSocialPostMeta,
} from "@/lib/social-metrics";
import {
  isSocialMetricPlatform,
  metricsPayloadFromProofEntries,
  normalizeProofHref,
  proofEntriesFromReport,
  proofEntryHasMetrics,
} from "@/lib/delivery-report-ui";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function metricOrNull(value) {
  if (value === "" || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function entrySnapshot(entry) {
  const url = normalizeProofHref(entry?.url);
  if (!url) return null;
  return {
    url,
    views: metricOrNull(entry.views),
    likes: metricOrNull(entry.likes),
    comments: metricOrNull(entry.comments),
    shares: metricOrNull(entry.shares),
    reach: metricOrNull(entry.reach),
    platform: entry?.platform || null,
    platformLabel: entry?.platformLabel || null,
    title: entry?.title || null,
    source: entry?.source || null,
    extractedAt: entry?.extractedAt || null,
  };
}

/**
 * Enrich one URL into a proof entry with public metrics when available.
 */
export async function enrichProofEntryFromUrl(rawUrl) {
  const href = normalizeProofHref(rawUrl);
  if (!href) {
    return {
      url: "",
      views: null,
      likes: null,
      comments: null,
      shares: null,
      reach: null,
    };
  }

  const platform = detectSocialPlatform(href);
  if (!platform || !isSocialMetricPlatform(platform.id)) {
    return {
      url: href,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      reach: null,
      platform: platform?.id || null,
      platformLabel: platform?.label || null,
      source: "manual",
    };
  }

  const meta = await extractSocialPostMeta(href);
  return {
    url: meta.postUrl || href,
    views: meta.views ?? null,
    likes: meta.likes ?? null,
    comments: meta.comments ?? null,
    shares: meta.shares ?? null,
    reach: meta.reach ?? null,
    platform: meta.platform || platform.id,
    platformLabel: meta.platformLabel || platform.label,
    title: meta.title || null,
    source: meta.source || "manual",
    extractedAt: meta.extractedAt || new Date().toISOString(),
  };
}

function mergeKeepManual(previous, next) {
  const merged = { ...next };
  for (const key of ["views", "likes", "comments", "shares", "reach"]) {
    if (merged[key] == null && previous?.[key] != null) {
      merged[key] = previous[key];
    }
  }
  return merged;
}

/**
 * Enrich a list of proof entries in place (missing metrics or force).
 */
export async function enrichProofEntries(entries, options = {}) {
  const force = Boolean(options.force);
  const onlyMissing = options.onlyMissing !== false && !force;
  const delayMs = Number.isFinite(options.delayMs) ? options.delayMs : 0;
  const keepManual = options.keepManual !== false;
  const list = Array.isArray(entries) ? entries : [];
  const out = [];

  for (const raw of list) {
    const previous = entrySnapshot(raw);
    if (!previous) continue;

    const platform = detectSocialPlatform(previous.url);
    if (!platform || !isSocialMetricPlatform(platform.id)) {
      out.push(previous);
      continue;
    }

    if (onlyMissing && proofEntryHasMetrics(previous)) {
      out.push({
        ...previous,
        platform: previous.platform || platform.id,
        platformLabel: previous.platformLabel || platform.label,
      });
      continue;
    }

    try {
      const meta = await enrichProofEntryFromUrl(previous.url);
      const next = {
        url: meta.url,
        views: meta.views,
        likes: meta.likes,
        comments: meta.comments,
        shares: meta.shares,
        reach: meta.reach,
        platform: meta.platform,
        platformLabel: meta.platformLabel,
        title: meta.title,
        source: meta.source,
        extractedAt: meta.extractedAt,
      };
      out.push(keepManual ? mergeKeepManual(previous, next) : next);
    } catch {
      out.push(previous);
    }

    if (delayMs > 0) await sleep(delayMs);
  }

  return out;
}

/**
 * Refresh metrics for every social proof URL on a report and persist.
 * Pass `entries` to refresh from unsaved form state (saves those links too).
 */
export async function refreshDeliveryReportMetricsForId(reportId, options = {}) {
  const report = await db.deliveryReport.findUnique({
    where: { id: reportId },
  });
  if (!report) return { success: false, error: "not_found" };

  const existingEntries = Array.isArray(options.entries)
    ? options.entries
    : proofEntriesFromReport(report);

  const snapshots = existingEntries.map(entrySnapshot).filter(Boolean);
  if (!snapshots.length) {
    return { success: true, skipped: true, reason: "no_urls", report };
  }

  const refreshed = await enrichProofEntries(snapshots, {
    force: options.force !== false,
    onlyMissing: false,
    keepManual: options.keepManual !== false,
    delayMs: options.delayMs || 0,
  });

  const priorMetrics =
    report.metrics && typeof report.metrics === "object" ? report.metrics : {};
  const { proofLinks, metrics } = metricsPayloadFromProofEntries(refreshed, {
    socialSuggested: Boolean(priorMetrics.socialSuggested),
    targets: priorMetrics.targets || null,
  });

  const primary = refreshed.find(
    (row) =>
      row.views != null ||
      row.likes != null ||
      row.comments != null ||
      row.shares != null
  );

  const updated = await db.deliveryReport.update({
    where: { id: reportId },
    data: {
      proofLinks,
      metrics: {
        ...metrics,
        platform: primary?.platform || metrics.platform,
        platformLabel: primary?.platformLabel || metrics.platformLabel,
        title: primary?.title || metrics.title,
        source: primary?.source || metrics.source || "manual",
        extractedAt:
          primary?.extractedAt ||
          metrics.extractedAt ||
          new Date().toISOString(),
      },
    },
  });

  return {
    success: true,
    report: updated,
    refreshed: refreshed.length,
    withViews: refreshed.filter((row) => row.views != null).length,
    withEngagement: refreshed.filter((row) => proofEntryHasMetrics(row)).length,
  };
}

/**
 * Fill missing public metrics on a metrics payload (used on submit).
 */
export async function autofillMissingSocialMetrics(metrics, options = {}) {
  const prior =
    metrics && typeof metrics === "object" ? metrics : { entries: [] };
  const entries = Array.isArray(prior.entries) ? prior.entries : [];
  if (!entries.length) return prior;

  const enriched = await enrichProofEntries(entries, {
    force: false,
    onlyMissing: true,
    keepManual: true,
    delayMs: options.delayMs || 0,
  });

  const { metrics: next } = metricsPayloadFromProofEntries(enriched, {
    socialSuggested: Boolean(prior.socialSuggested),
    targets: prior.targets || null,
  });
  return next;
}

/**
 * Batch refresh for cron: recent submitted/approved reports with social proof URLs.
 */
export async function refreshDeliveryReportMetricsBatch(options = {}) {
  const limit = Number.isFinite(options.limit) ? options.limit : 25;
  const staleHours = Number.isFinite(options.staleHours)
    ? options.staleHours
    : 20;
  const delayMs = Number.isFinite(options.delayMs) ? options.delayMs : 250;
  const cutoff = new Date(Date.now() - staleHours * 60 * 60 * 1000);

  const reports = await db.deliveryReport.findMany({
    where: {
      status: { in: ["SUBMITTED", "APPROVED"] },
      NOT: { proofLinks: { equals: [] } },
    },
    orderBy: { updatedAt: "desc" },
    take: Math.max(limit * 3, 50),
    select: {
      id: true,
      proofLinks: true,
      metrics: true,
      updatedAt: true,
    },
  });

  const candidates = reports.filter((report) => {
    const entries = proofEntriesFromReport(report);
    const hasSocial = entries.some((entry) => {
      const platform = detectSocialPlatform(entry.url);
      return platform && isSocialMetricPlatform(platform.id);
    });
    if (!hasSocial) return false;

    const extractedAt = report.metrics?.extractedAt
      ? new Date(report.metrics.extractedAt)
      : null;
    if (!extractedAt || Number.isNaN(extractedAt.getTime())) return true;
    return extractedAt < cutoff;
  });

  const queue = candidates.slice(0, limit);
  const summary = {
    scanned: reports.length,
    matched: candidates.length,
    attempted: queue.length,
    refreshed: 0,
    failed: 0,
    withViews: 0,
  };

  for (const row of queue) {
    try {
      const result = await refreshDeliveryReportMetricsForId(row.id, {
        delayMs: 0,
        keepManual: true,
        force: true,
      });
      if (result.success && !result.skipped) {
        summary.refreshed += 1;
        summary.withViews += result.withViews || 0;
      }
    } catch {
      summary.failed += 1;
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  return summary;
}
