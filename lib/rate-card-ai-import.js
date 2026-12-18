/**
 * OpenAI → structured rate-card draft → Smart rate card sections.
 */

import { z } from "zod";
import { normalizeSectionKind } from "@/lib/rate-card-section-kinds";
import { getAdTypesForMediaType } from "@/lib/ad-types";
import { GHANA_TV_SEGMENT_ROWS } from "@/lib/rate-card-ghana-segments";
import {
  buildCompletenessRepairPrompt,
  buildRateCardAiSystemPrompt,
  buildSpotEnrichPrompt,
  ghanaTimeLookup,
  matchGhanaProduct,
} from "@/lib/rate-card-ai-domain";
import {
  getAdTypeTemplateKeyForKind,
  getSmartRateCardTemplate,
  TV_AD_TYPE_IDS,
  RADIO_AD_TYPE_IDS,
} from "@/lib/rate-card-templates";

/**
 * Fixed rate fields (avoid z.record — OpenAI structured output often fails / empties it).
 * Spot: sec15/30/45/60 · Length: min5/10/15/30 · Flat/package: rate
 */
export const rateCardAiRateFieldsSchema = z
  .object({
    sec15: z.number().optional().nullable(),
    sec30: z.number().optional().nullable(),
    sec45: z.number().optional().nullable(),
    sec60: z.number().optional().nullable(),
    min5: z.number().optional().nullable(),
    min10: z.number().optional().nullable(),
    min15: z.number().optional().nullable(),
    min30: z.number().optional().nullable(),
    rate: z.number().optional().nullable(),
  })
  .optional()
  .nullable();

export const rateCardAiDraftSchema = z.object({
  stationName: z.string().optional().nullable(),
  currency: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  detectedLayout: z
    .enum(["ghana_m_classes", "generic", "unknown"])
    .optional()
    .nullable(),
  segments: z.array(z.string()).optional().nullable(),
  sections: z.array(
    z.object({
      title: z.string(),
      kind: z.enum(["spot", "flat", "length", "package"]),
      confidence: z.number().optional().nullable(),
      rows: z.array(
        z.object({
          segment: z.string(),
          days: z.string().optional().nullable(),
          timeRange: z.string().optional().nullable(),
          programs: z.string().optional().nullable(),
          notes: z.string().optional().nullable(),
          rates: rateCardAiRateFieldsSchema,
        })
      ),
    })
  ),
});

export const RATE_CARD_AI_SYSTEM_PROMPT = buildRateCardAiSystemPrompt();
export const RATE_CARD_AI_SPOT_ENRICH_PROMPT = buildSpotEnrichPrompt();
export { buildCompletenessRepairPrompt };

const GHANA_TIME_BY_SEGMENT_DAYS = (() => {
  const map = new Map();
  for (const row of GHANA_TV_SEGMENT_ROWS) {
    // First clock wins for single-fill; refine() expands multi-window rows
    if (!map.has(`${row.segment}||${row.days}`)) {
      map.set(`${row.segment}||${row.days}`, {
        timeRange: row.timeRange,
        programs: row.programs,
      });
    }
  }
  return map;
})();

const GHANA_TIME_MULTI = ghanaTimeLookup();

function parseMoney(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  let raw = String(value).trim();
  if (!raw || /^[-–—]$/.test(raw) || /^n\/?a$/i.test(raw)) return null;
  // European-style 2.900,90 → 2900.90 ; US 2,900.90 → 2900.90
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
    raw = raw.replace(/\./g, "").replace(",", ".");
  } else {
    raw = raw.replace(/,/g, "");
  }
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function normalizeDays(raw) {
  const s = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, "-");
  if (!s) return "Mon–Fri";
  if (
    s.includes("sat") ||
    s.includes("weekend") ||
    s.includes("sun") ||
    s === "we"
  ) {
    return "Sat–Sun";
  }
  return "Mon–Fri";
}

function normalizeSegmentLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const key = s.toLowerCase().replace(/\s+/g, "");
  if (key === "premium" || key === "prem") return "Premium";
  if (/^m1$/.test(key)) return "M1";
  if (/^m2$/.test(key)) return "M2";
  if (/^m3$/.test(key)) return "M3";
  if (/^m4$/.test(key)) return "M4";
  // Map common hallucinations back when Ghana layout detected — handled later
  return s;
}

function canonicalizeInventedSegments(segment, isGhana) {
  const normalized = normalizeSegmentLabel(segment);
  if (!isGhana) return normalized;
  const key = String(segment || "")
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  if (
    key === "premium" ||
    key === "prem" ||
    key.includes("prime time") ||
    key === "prime" ||
    key === "peak"
  ) {
    return "Premium";
  }
  // Drop generic Western dayparts — second pass should refill with M1–M4
  if (
    key.includes("off-peak") ||
    key.includes("off peak") ||
    key === "offpeak" ||
    key === "all day" ||
    key === "allday" ||
    key === "daytime" ||
    key === "night" ||
    key === "overnight"
  ) {
    return "";
  }
  return normalized;
}

function normalizeRates(kind, rates) {
  const out = {};
  if (!rates || typeof rates !== "object") return out;

  // Preferred structured fields from the AI schema + already-normalized keys
  const fieldMap = [
    ["sec15", "15"],
    ["sec30", "30"],
    ["sec45", "45"],
    ["sec60", "60"],
    ["15", "15"],
    ["30", "30"],
    ["45", "45"],
    ["60", "60"],
    ["min5", "5min"],
    ["min10", "10min"],
    ["min15", "15min"],
    ["min30", "30min"],
    ["5min", "5min"],
    ["10min", "10min"],
    ["15min", "15min"],
    ["30min", "30min"],
    ["rate", "rate"],
  ];
  for (const [from, to] of fieldMap) {
    if (!(from in rates)) continue;
    const money = parseMoney(rates[from]);
    if (money == null || money < 0) continue;
    if (kind === "spot" && to === "rate") {
      out["30"] = money;
      continue;
    }
    if (kind === "length" && to === "rate") {
      out["5min"] = money;
      continue;
    }
    if (kind === "spot" && to.endsWith("min")) continue;
    if (kind === "length" && ["15", "30", "45", "60"].includes(to)) {
      // length cards sometimes mis-tag minute bands as sec*
      continue;
    }
    if ((kind === "flat" || kind === "package") && to !== "rate") {
      if (["15", "30", "45", "60", "5min", "10min", "15min", "30min"].includes(to)) {
        out.rate = money;
      }
      continue;
    }
    out[to] = money;
  }

  // Legacy / free-form keys (record-style or "60 secs")
  for (const [key, value] of Object.entries(rates)) {
    if (fieldMap.some(([from]) => from === key)) continue;
    const money = parseMoney(value);
    if (money == null || money < 0) continue;
    const k = String(key)
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[–—>/]/g, "");

    if (kind === "spot") {
      if (
        k.includes("60") ||
        k === "sec60" ||
        k === "1min" ||
        k === "60s" ||
        k === "60sec" ||
        k === "60secs"
      )
        out["60"] = money;
      else if (k.includes("45") || k === "sec45" || k === "45s" || k === "45sec")
        out["45"] = money;
      else if (
        (k.includes("30") && !k.includes("300") && !k.includes("30min")) ||
        k === "sec30" ||
        k === "30s" ||
        k === "30sec"
      )
        out["30"] = money;
      else if (
        (k.includes("15") && !k.includes("150") && !k.includes("15min")) ||
        k === "sec15" ||
        k === "15s" ||
        k === "15sec"
      )
        out["15"] = money;
      else if (k === "rate" || k === "price" || k === "amount") out["30"] = money;
      else if (/^\d+$/.test(k)) out[k] = money;
    } else if (kind === "length") {
      if (k.includes("5min") || k === "5" || k === "min5" || k.includes("upto5"))
        out["5min"] = money;
      else if (k.includes("10min") || k === "10" || k === "min10")
        out["10min"] = money;
      else if (k.includes("15min") || k === "15" || k === "min15")
        out["15min"] = money;
      else if (k.includes("30min") || k === "30" || k === "min30")
        out["30min"] = money;
      else if (k === "rate" || k === "price") out["5min"] = money;
    } else {
      out.rate = money;
    }
  }
  return out;
}

function normalizeSectionTitle(title, kind) {
  const raw = String(title || "").trim();
  if (!raw) return raw;
  const matched = matchGhanaProduct(raw);
  if (matched) return matched.title;
  if (kind === "spot" && /spot/i.test(raw) && !/tvc|lpm|jingle/i.test(raw)) {
    return "TVC";
  }
  return raw;
}

function rowHasAnyRate(rates) {
  return rates && Object.keys(rates).some((k) => rates[k] != null && rates[k] > 0);
}

function enrichGhanaTimeRange(row, isGhana) {
  if (!isGhana) return row;
  if (row.timeRange) return row;
  const hit = GHANA_TIME_BY_SEGMENT_DAYS.get(`${row.segment}||${row.days}`);
  if (!hit) return row;
  return {
    ...row,
    timeRange: hit.timeRange || row.timeRange,
    programs: row.programs || hit.programs || "",
  };
}

export function normalizeRateCardAiDraft(raw) {
  // Do NOT safeParse with the AI schema here — Zod strips already-normalized
  // rate keys ("15"/"30"/…) so a second refine/apply would wipe every row.
  const parsed = {
    stationName: raw?.stationName ?? null,
    currency: raw?.currency ?? "GHS",
    notes: raw?.notes ?? null,
    detectedLayout: raw?.detectedLayout ?? "unknown",
    segments: Array.isArray(raw?.segments) ? raw.segments : [],
    sections: Array.isArray(raw?.sections) ? raw.sections : [],
  };

  const rawHasMClass = (parsed.sections || []).some((section) =>
    (section.rows || []).some((row) =>
      /^m[1-4]$/i.test(String(row?.segment || "").trim())
    )
  );
  const detected =
    parsed.detectedLayout === "ghana_m_classes" ||
    rawHasMClass ||
    (Array.isArray(parsed.segments) &&
      parsed.segments.some((s) => /^m[1-4]$/i.test(String(s).trim())))
      ? "ghana_m_classes"
      : parsed.detectedLayout || "unknown";
  // Only strip Western dayparts when M-classes are actually present
  const stripWesternDayparts = detected === "ghana_m_classes" && rawHasMClass;

  const sections = [];
  const segmentSet = new Set(
    (parsed.segments || []).map((s) => String(s || "").trim()).filter(Boolean)
  );

  for (const section of parsed.sections || []) {
    const kind = normalizeSectionKind(section.kind || "spot");
    const title = normalizeSectionTitle(section.title, kind);
    if (!title) continue;
    const rows = [];
    for (const row of section.rows || []) {
      let segment = canonicalizeInventedSegments(
        normalizeSegmentLabel(row.segment),
        stripWesternDayparts
      );
      segment = String(segment || "").trim();
      if (!segment) continue;
      segmentSet.add(segment);
      const rates = normalizeRates(kind, row.rates);
      // Keep row if it has a price; also keep when rates missing but notes carry a number
      let nextRates = rates;
      if (!rowHasAnyRate(nextRates) && row.notes) {
        const fromNotes = parseMoney(row.notes);
        if (fromNotes != null && fromNotes > 0) {
          nextRates =
            kind === "flat" || kind === "package"
              ? { rate: fromNotes }
              : kind === "length"
                ? { "5min": fromNotes }
                : { "30": fromNotes };
        }
      }
      if (!rowHasAnyRate(nextRates)) continue;
      let next = {
        segment,
        days: normalizeDays(row.days),
        timeRange: String(row.timeRange || "").trim(),
        programs: String(row.programs || "").trim(),
        notes: String(row.notes || "").trim(),
        rates: nextRates,
      };
      next = enrichGhanaTimeRange(next, detected === "ghana_m_classes");
      rows.push(next);
    }
    if (!rows.length) continue;
    const confidence =
      typeof section.confidence === "number" && Number.isFinite(section.confidence)
        ? Math.min(1, Math.max(0, section.confidence))
        : null;
    sections.push({
      title,
      kind,
      confidence,
      rows,
    });
  }

  // Prefer TVC as first spot section title uniqueness
  const byTitle = new Map();
  for (const section of sections) {
    const key = section.title.toLowerCase();
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, section);
      continue;
    }
    // Keep the one with more rows / more rate cells
    const score = (s) =>
      s.rows.length * 10 +
      s.rows.reduce((n, r) => n + Object.keys(r.rates || {}).length, 0);
    if (score(section) > score(existing)) byTitle.set(key, section);
  }

  const mergedSections = [...byTitle.values()];

  return {
    stationName: String(parsed.stationName || "").trim() || null,
    currency: String(parsed.currency || "GHS").trim() || "GHS",
    notes: String(parsed.notes || "").trim() || null,
    detectedLayout: detected,
    segments: [...segmentSet],
    sections: mergedSections,
  };
}

function mergeRateMaps(a = {}, b = {}) {
  const out = { ...(a || {}) };
  for (const [key, value] of Object.entries(b || {})) {
    if (value == null || value === "") continue;
    const money = typeof value === "number" ? value : parseMoney(value);
    if (money == null || money < 0) continue;
    if (out[key] == null || out[key] === "") out[key] = money;
  }
  return out;
}

function spotDurationCount(rates = {}) {
  return ["15", "30", "45", "60"].filter(
    (k) => rates[k] != null && Number(rates[k]) > 0
  ).length;
}

/**
 * Score how complete a draft is for publish-ready import.
 * Higher = fewer manual edits needed.
 */
export function scoreDraftCompleteness(draft) {
  const normalized = normalizeRateCardAiDraft(draft);
  const gaps = [];
  const isGhana =
    normalized.detectedLayout === "ghana_m_classes" ||
    normalized.sections.some((s) =>
      s.rows.some((r) => /^M[1-4]$/i.test(r.segment) || r.segment === "Premium")
    );

  const tvc =
    normalized.sections.find((s) => s.title.toLowerCase() === "tvc") ||
    normalized.sections.find((s) => s.kind === "spot");
  const products = normalized.sections.filter(
    (s) => s.title.toLowerCase() !== "tvc" && s.kind !== "spot"
  );

  let score = 0;
  const max = 100;

  if (!tvc) {
    gaps.push("Missing TVC / spot duration grid");
  } else {
    score += 15;
    const segments = new Set(tvc.rows.map((r) => r.segment));
    const expected = ["Premium", "M1", "M2", "M3", "M4"];
    const hit = expected.filter((s) => segments.has(s));
    score += Math.min(25, hit.length * 5);
    for (const s of expected) {
      if (isGhana && !segments.has(s)) gaps.push(`TVC missing ${s} rows`);
    }

    const hasWeekday = tvc.rows.some((r) => r.days === "Mon–Fri");
    const hasWeekend = tvc.rows.some((r) => r.days === "Sat–Sun");
    if (hasWeekday) score += 5;
    if (hasWeekend) score += 10;
    else if (isGhana) gaps.push("TVC missing Sat–Sun rows (if printed on card)");

    const avgDur =
      tvc.rows.length === 0
        ? 0
        : tvc.rows.reduce((n, r) => n + spotDurationCount(r.rates), 0) /
          tvc.rows.length;
    score += Math.min(20, Math.round(avgDur * 5));
    if (avgDur < 3) {
      gaps.push("TVC rows missing some 60/45/30/15 prices");
    }

    if (tvc.rows.length >= 8) score += 5;
    else if (tvc.rows.length >= 5) score += 3;
  }

  if (products.length >= 4) score += 15;
  else if (products.length >= 2) score += 10;
  else if (products.length >= 1) score += 5;
  if (isGhana && products.length < 2) {
    gaps.push("Few product columns (LPM, Crawlers, etc.) — check if printed");
  }

  const totalRows = normalized.sections.reduce(
    (n, s) => n + (s.rows?.length || 0),
    0
  );
  if (totalRows >= 20) score += 5;
  else if (totalRows >= 10) score += 3;

  return {
    score: Math.min(max, score),
    gaps,
    isGhana,
    sectionCount: normalized.sections.length,
    rowCount: totalRows,
    tvcRows: tvc?.rows?.length || 0,
    productCount: products.length,
  };
}

/** Merge enrichment draft into base (prefer richer TVC + add missing product sections). */
export function mergeRateCardAiDrafts(baseRaw, enrichRaw) {
  const base = normalizeRateCardAiDraft(baseRaw);
  const enrich = normalizeRateCardAiDraft(enrichRaw);
  const map = new Map(
    base.sections.map((s) => [s.title.toLowerCase(), { ...s, rows: [...s.rows] }])
  );

  for (const section of enrich.sections) {
    const key = section.title.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, section);
      continue;
    }
    const rowKey = (r) =>
      `${r.segment}||${r.days}||${r.timeRange || ""}`.toLowerCase();
    const rows = new Map(existing.rows.map((r) => [rowKey(r), r]));
    for (const row of section.rows) {
      const k = rowKey(row);
      const prev = rows.get(k);
      if (!prev) {
        rows.set(k, row);
        continue;
      }
      rows.set(k, {
        ...prev,
        timeRange: prev.timeRange || row.timeRange,
        programs: prev.programs || row.programs,
        notes: prev.notes || row.notes,
        // Prefer non-empty cells from either side (enrich fills gaps in base)
        rates: mergeRateMaps(prev.rates, row.rates),
      });
    }
    map.set(key, {
      ...existing,
      kind: existing.kind || section.kind,
      confidence: Math.max(existing.confidence || 0, section.confidence || 0) || null,
      rows: [...rows.values()],
    });
  }

  return {
    ...base,
    detectedLayout:
      base.detectedLayout === "ghana_m_classes" ||
      enrich.detectedLayout === "ghana_m_classes"
        ? "ghana_m_classes"
        : base.detectedLayout || enrich.detectedLayout,
    segments: [
      ...new Set([...(base.segments || []), ...(enrich.segments || [])]),
    ],
    sections: [...map.values()],
  };
}

/**
 * Domain-aware cleanup: canonical titles/kinds, Ghana clocks, weekend split.
 * Does NOT invent prices — only reshapes rows that already have rates.
 */
export function refineRateCardAiDraft(draft) {
  const normalized = normalizeRateCardAiDraft(draft);
  const isGhana =
    normalized.detectedLayout === "ghana_m_classes" ||
    normalized.sections.some((s) =>
      s.rows.some((r) => /^M[1-4]$/i.test(r.segment) || r.segment === "Premium")
    );

  const sections = normalized.sections.map((section) => {
    const product = matchGhanaProduct(section.title);
    const title = product?.title || section.title;
    const kind = product?.kind
      ? normalizeSectionKind(product.kind)
      : section.kind;

    let rows = section.rows.map((row) => {
      let next = { ...row, rates: { ...row.rates } };
      if (isGhana && !next.timeRange) {
        const hit = GHANA_TIME_BY_SEGMENT_DAYS.get(
          `${next.segment}||${next.days}`
        );
        if (hit) {
          next.timeRange = hit.timeRange || next.timeRange;
          next.programs = next.programs || hit.programs || "";
        }
      }
      return next;
    });

    // Expand multi-window M1/M2 when AI collapsed clocks but kept one priced row
    // (same rates — clocks come from the Ghana legend, not invented money).
    if (isGhana && (kind === "spot" || kind === "flat")) {
      const expanded = [];
      const seen = new Set();
      for (const row of rows) {
        const multi = GHANA_TIME_MULTI.get(`${row.segment}||${row.days}`) || [];
        if (multi.length <= 1 || row.timeRange) {
          const k = `${row.segment}||${row.days}||${row.timeRange || ""}`;
          if (!seen.has(k)) {
            seen.add(k);
            expanded.push(row);
          }
          continue;
        }
        for (const clock of multi) {
          const k = `${row.segment}||${row.days}||${clock.timeRange || ""}`;
          if (seen.has(k)) continue;
          seen.add(k);
          expanded.push({
            ...row,
            timeRange: clock.timeRange || "",
            programs: row.programs || clock.programs || "",
          });
        }
      }
      rows = expanded;
    }

    // Prefer Ghana segment option order
    if (isGhana) {
      const order = { Premium: 0, M1: 1, M2: 2, M3: 3, M4: 4 };
      rows.sort((a, b) => {
        const ao = order[a.segment] ?? 50;
        const bo = order[b.segment] ?? 50;
        if (ao !== bo) return ao - bo;
        if (a.days !== b.days) return a.days === "Mon–Fri" ? -1 : 1;
        return String(a.timeRange).localeCompare(String(b.timeRange));
      });
    }

    return {
      ...section,
      title,
      kind,
      rows,
    };
  });

  // Prefer canonical product titles when merging duplicates
  const byTitle = new Map();
  for (const section of sections) {
    const key = section.title.toLowerCase();
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, section);
      continue;
    }
    const merged = mergeRateCardAiDrafts(
      { ...normalized, sections: [existing] },
      { ...normalized, sections: [section] }
    );
    byTitle.set(key, merged.sections[0]);
  }

  const ordered = [...byTitle.values()].sort((a, b) => {
    const rank = (title) => {
      const t = title.toLowerCase();
      if (t === "tvc") return 0;
      if (t === "lpm") return 1;
      if (t.startsWith("documentary")) return 80;
      if (t.includes("funeral") || t.includes("announcement")) return 90;
      if (t.includes("music") || t.includes("preach")) return 100;
      return 40;
    };
    const d = rank(a.title) - rank(b.title);
    return d !== 0 ? d : a.title.localeCompare(b.title);
  });

  return {
    ...normalized,
    detectedLayout: isGhana ? "ghana_m_classes" : normalized.detectedLayout,
    segments: isGhana
      ? [
          ...new Set([
            "Premium",
            "M1",
            "M2",
            "M3",
            "M4",
            ...(normalized.segments || []),
          ]),
        ]
      : normalized.segments,
    sections: ordered,
  };
}

export const rateCardInventorySchema = z.object({
  stationName: z.string().optional().nullable(),
  detectedLayout: z
    .enum(["ghana_m_classes", "generic", "unknown"])
    .optional()
    .nullable(),
  hasSpotDurationGrid: z.boolean().optional().nullable(),
  products: z
    .array(
      z.object({
        title: z.string(),
        kind: z.enum(["spot", "flat", "length", "package"]),
        notes: z.string().optional().nullable(),
      })
    )
    .optional()
    .nullable(),
  segmentLabelsSeen: z.array(z.string()).optional().nullable(),
  pagesOrRegions: z.array(z.string()).optional().nullable(),
});

function resolveAdTypeId(title, listingType = "TV") {
  const key = String(title || "")
    .trim()
    .toLowerCase();
  const slug = key.replace(/\s+/g, "-");
  const compact = key.replace(/[^a-z0-9]+/g, "");
  const catalog = getAdTypesForMediaType(
    String(listingType || "tv").toLowerCase()
  );
  const matched = catalog.find((a) => {
    const id = String(a.id || "").toLowerCase();
    const label = String(a.label || "").toLowerCase();
    const full = String(a.fullName || "").toLowerCase();
    return (
      id === slug ||
      label === key ||
      full === key ||
      compact === id.replace(/-/g, "") ||
      compact.startsWith(id.replace(/-/g, "")) ||
      key.includes(label) ||
      key.includes(full.toLowerCase())
    );
  });
  if (matched) return matched.id;

  // Fuzzy product names not always in catalog titles
  if (/^tvc\b|television\s*commercial|spot\s*advert/i.test(key)) return "tvc";
  if (/\blpms?\b|live\s*programme\s*mention/i.test(key)) return "lpm";
  if (/documentar/i.test(key)) return "documentary";
  if (/product\s*placement/i.test(key)) return "product-placement";
  if (/sponsor/i.test(key)) return "sponsorship";
  if (/jingle/i.test(key)) return "jingle";
  if (/announcement|funeral|promo\s*announce/i.test(key)) return "announcement";

  const ids = listingType === "RADIO" ? RADIO_AD_TYPE_IDS : TV_AD_TYPE_IDS;
  if (ids.includes(slug)) return slug;
  return "custom";
}

/**
 * Visible Ad Type cell.
 * Standard catalog ids stay as ids for booking matchers; unknown products
 * store the section title (never the literal "custom").
 */
function adTypeCellValue(sectionTitle, adTypeId) {
  if (adTypeId && adTypeId !== "custom") return adTypeId;
  return String(sectionTitle || "").trim() || "custom";
}

function rowValuesForKind(kind, sectionTitle, adTypeId, row) {
  const adType = adTypeCellValue(sectionTitle, adTypeId);
  if (kind === "flat") {
    return {
      "Ad Type": adType,
      "Variant / Segment": row.segment,
      "Time range": row.timeRange || "",
      Days: row.days || "Mon–Fri",
      Rate: row.rates?.rate != null ? String(row.rates.rate) : "",
      Notes: row.notes || row.programs || "",
    };
  }
  if (kind === "length") {
    return {
      "Ad Type": adType,
      "Time Class / Segment": row.segment,
      "Time range": row.timeRange || "",
      Days: row.days || "Mon–Fri",
      "5 mins": row.rates?.["5min"] != null ? String(row.rates["5min"]) : "",
      "10 mins": row.rates?.["10min"] != null ? String(row.rates["10min"]) : "",
      "15 mins": row.rates?.["15min"] != null ? String(row.rates["15min"]) : "",
      "30 mins": row.rates?.["30min"] != null ? String(row.rates["30min"]) : "",
      Notes: row.notes || row.programs || "",
    };
  }
  if (kind === "package") {
    return {
      "Ad Type": adType,
      Package: row.segment,
      "Package rate": row.rates?.rate != null ? String(row.rates.rate) : "",
      Notes: row.notes || row.programs || "",
    };
  }
  return {
    "Ad Type": adType,
    "Time Class / Segment": row.segment,
    "Time range": row.timeRange || "",
    Days: row.days || "Mon–Fri",
    "60 secs": row.rates?.["60"] != null ? String(row.rates["60"]) : "",
    "45 secs": row.rates?.["45"] != null ? String(row.rates["45"]) : "",
    "30 secs": row.rates?.["30"] != null ? String(row.rates["30"]) : "",
    "15 secs": row.rates?.["15"] != null ? String(row.rates["15"]) : "",
    Impressions: "",
    Programs: row.programs || "",
  };
}

function draftNeedsSpotEnrichment(draft) {
  const { score, gaps, isGhana, tvcRows, productCount } =
    scoreDraftCompleteness(draft);
  // Publish-ready bar: Ghana cards need fuller coverage
  if (isGhana) {
    if (score < 75) return true;
    if (tvcRows < 8) return true;
    if (productCount < 2) return true;
    if (gaps.some((g) => /missing M[1-4]|missing Premium|60\/45\/30\/15/i.test(g)))
      return true;
    return false;
  }
  if (score < 55) return true;
  if (tvcRows < 4) return true;
  return gaps.length > 2;
}

export { draftNeedsSpotEnrichment };

/**
 * Apply a normalized AI draft onto an existing rate card (creates sections + tables).
 * Matching titles are overwritten by default (AI import replaces that format’s table).
 * `replaceExisting` wipes the whole card first.
 */
export async function applyRateCardAiDraft(db, {
  rateCardId,
  draft,
  listingType = "TV",
  replaceExisting = false,
  overwriteMatching = true,
}) {
  const normalized = refineRateCardAiDraft(draft);
  if (!normalized.sections.length) {
    throw new Error("Draft has no usable sections");
  }

  if (replaceExisting) {
    await db.rateCardSection.deleteMany({ where: { rateCardId } });
  }

  const existingSections = await db.rateCardSection.findMany({
    where: { rateCardId },
    select: { id: true, title: true, sortOrder: true },
  });
  const existingByTitle = new Map(
    existingSections.map((s) => [
      String(s.title || "").trim().toLowerCase(),
      s,
    ])
  );

  let maxSort =
    existingSections.reduce(
      (max, s) => Math.max(max, s.sortOrder ?? -1),
      -1
    );

  const created = [];

  for (const sectionDef of normalized.sections) {
    const title = sectionDef.title.trim();
    const titleKey = title.toLowerCase();
    const existing = existingByTitle.get(titleKey);

    if (existing && !overwriteMatching && !replaceExisting) {
      created.push({ title, skipped: true, reason: "already exists" });
      continue;
    }

    const kind = normalizeSectionKind(sectionDef.kind);
    const adTypeId = resolveAdTypeId(title, listingType);
    const templateKey = getAdTypeTemplateKeyForKind(adTypeId, kind);
    let template = getSmartRateCardTemplate(templateKey);
    if (!template) {
      template = getSmartRateCardTemplate(
        getAdTypeTemplateKeyForKind("custom", kind)
      );
    }
    if (!template) {
      created.push({ title, skipped: true, reason: "no template" });
      continue;
    }

    let sortOrder = existing?.sortOrder;
    let replaced = false;
    if (existing) {
      await db.rateCardSection.delete({ where: { id: existing.id } });
      existingByTitle.delete(titleKey);
      replaced = true;
      if (sortOrder == null) sortOrder = ++maxSort;
    } else {
      maxSort += 1;
      sortOrder = maxSort;
    }

    const section = await db.rateCardSection.create({
      data: {
        rateCardId,
        title,
        kind,
        sortOrder,
      },
    });
    existingByTitle.set(titleKey, {
      id: section.id,
      title,
      sortOrder,
    });

    const table = await db.smartTable.create({
      data: {
        sectionId: section.id,
        title: template.defaultTitle || (kind === "package" ? "Packages" : "Rates"),
        sortOrder: 0,
      },
    });

    const columnNameToId = new Map();
    const segmentOptions = [
      ...new Set(sectionDef.rows.map((r) => r.segment).filter(Boolean)),
    ];

    for (let i = 0; i < template.columns.length; i++) {
      const col = template.columns[i];
      let config = col.config ? { ...col.config } : null;
      if (config?.role === "time_class" && segmentOptions.length > 0) {
        config = {
          ...config,
          options: segmentOptions,
          placeholder: config.placeholder || "Segment",
        };
      }
      const createdColumn = await db.smartTableColumn.create({
        data: {
          tableId: table.id,
          name: col.name,
          dataType: col.dataType,
          displayOrder: i,
          isVisibleOnFrontend:
            typeof col.isVisibleOnFrontend === "boolean"
              ? col.isVisibleOnFrontend
              : true,
          isRequiredForBooking:
            typeof col.isRequiredForBooking === "boolean"
              ? col.isRequiredForBooking
              : false,
          config,
        },
      });
      columnNameToId.set(createdColumn.name, createdColumn.id);
    }

    for (let rowIndex = 0; rowIndex < sectionDef.rows.length; rowIndex++) {
      const rowDef = sectionDef.rows[rowIndex];
      const values = rowValuesForKind(kind, title, adTypeId, rowDef);
      const createdRow = await db.smartTableRow.create({
        data: {
          tableId: table.id,
          isBookable: true,
          sortOrder: rowIndex,
        },
      });
      const cellsData = template.columns.map((col) => ({
        rowId: createdRow.id,
        columnId: columnNameToId.get(col.name),
        value: Object.prototype.hasOwnProperty.call(values, col.name)
          ? String(values[col.name] ?? "")
          : "",
      }));
      if (cellsData.length) {
        await db.smartTableCell.createMany({ data: cellsData });
      }
    }

    created.push({
      title,
      kind,
      sectionId: section.id,
      rows: sectionDef.rows.length,
      skipped: false,
      replaced,
    });
  }

  return { draft: normalized, created };
}

export function summarizeDraft(draft) {
  const normalized = refineRateCardAiDraft(draft);
  const completeness = scoreDraftCompleteness(normalized);
  return {
    sectionCount: normalized.sections.length,
    rowCount: normalized.sections.reduce((n, s) => n + s.rows.length, 0),
    kinds: [...new Set(normalized.sections.map((s) => s.kind))],
    titles: normalized.sections.map((s) => s.title),
    detectedLayout: normalized.detectedLayout,
    completenessScore: completeness.score,
    completenessGaps: completeness.gaps.slice(0, 6),
  };
}
