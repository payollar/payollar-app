/**
 * Backfill Instagram + Facebook follower counts from portfolio URLs.
 *
 * Usage:
 *   node --env-file=.env scripts/sync-meta-stats.mjs
 *   node --env-file=.env scripts/sync-meta-stats.mjs --only-missing
 *   node --env-file=.env scripts/sync-meta-stats.mjs --platform=instagram
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseArgs(argv) {
  const options = {
    onlyMissing: false,
    limit: null,
    delayMs: 500,
    platform: "both",
  };
  for (const arg of argv) {
    if (arg === "--only-missing") options.onlyMissing = true;
    else if (arg.startsWith("--limit=")) options.limit = Number(arg.slice(8));
    else if (arg.startsWith("--delay=")) options.delayMs = Number(arg.slice(8));
    else if (arg.startsWith("--platform=")) options.platform = arg.slice(11);
  }
  return options;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseCount(value) {
  if (value == null || value === "") return null;
  const raw = String(value).trim().replace(/,/g, "");
  const abbreviated = raw.match(/^([\d.]+)\s*([KkMmBb])$/);
  if (abbreviated) {
    const base = Number(abbreviated[1]);
    if (!Number.isFinite(base)) return null;
    const mult =
      abbreviated[2].toLowerCase() === "k"
        ? 1e3
        : abbreviated[2].toLowerCase() === "m"
          ? 1e6
          : 1e9;
    return Math.round(base * mult);
  }
  const number = Number(raw);
  return Number.isFinite(number) ? Math.round(number) : null;
}

function collectCookies(res) {
  if (typeof res.headers.getSetCookie === "function") {
    return res.headers
      .getSetCookie()
      .map((line) => String(line).split(";")[0])
      .filter(Boolean);
  }
  return [];
}

function mergeCookies(existing, additions) {
  const map = new Map();
  for (const part of String(existing || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const i = part.indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const part of additions) {
    const i = part.indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function fetchHtml(url, cookie = "", referer = "") {
  const headers = {
    "User-Agent": UA,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": referer ? "same-origin" : "none",
    "Sec-Fetch-User": "?1",
  };
  if (cookie) headers.Cookie = cookie;
  if (referer) headers.Referer = referer;
  const res = await fetch(url, { headers, redirect: "follow" });
  const html = await res.text();
  return { ok: res.ok, status: res.status, html, cookies: collectCookies(res) };
}

function handleFromUrls(urls, platform) {
  for (const raw of urls || []) {
    try {
      const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const parsed = new URL(withProto);
      const host = parsed.hostname.replace(/^www\./, "");
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (platform === "instagram") {
        if (!host.includes("instagram.com") && !host.includes("instagr.am")) {
          continue;
        }
        return (parts[0] || "").replace(/^@/, "");
      }
      if (platform === "facebook") {
        if (
          !host.includes("facebook.com") &&
          !host.includes("fb.com") &&
          !host.includes("fb.watch")
        ) {
          continue;
        }
        if (parts[0] === "profile.php") return parts.join("/") || raw;
        return parts[0] || "";
      }
    } catch {
      /* continue */
    }
  }
  return "";
}

async function fetchInstagram(handle) {
  const home = await fetchHtml("https://www.instagram.com/");
  let cookie = mergeCookies("", home.cookies);
  const profile = await fetchHtml(
    `https://www.instagram.com/${encodeURIComponent(handle)}/`,
    cookie,
    "https://www.instagram.com/"
  );
  const html = profile.html;
  const exact = html.match(/"follower_count"\s*:\s*(\d+)/);
  const meta = html.match(/content="([^"]*?([\d.,]+[KkMmBb]?)\s*Followers[^"]*)"/i);
  const followerCount = exact
    ? parseCount(exact[1])
    : meta
      ? parseCount(meta[2])
      : null;
  if (followerCount == null) return null;
  return {
    handle: `@${handle}`,
    profileUrl: `https://www.instagram.com/${handle}/`,
    followerCount,
  };
}

async function fetchFacebook(handle) {
  const url = handle.startsWith("http")
    ? handle
    : `https://www.facebook.com/${handle}`;
  const page = await fetchHtml(url);
  const html = page.html;
  const exact = html.match(/"follower_count"\s*:\s*(\d+)/);
  const text = html.match(/([\d.,]+)\s*Followers/i);
  const followerCount = exact
    ? parseCount(exact[1])
    : text
      ? parseCount(text[1])
      : null;
  if (followerCount == null) return null;
  return {
    handle,
    profileUrl: url.replace(/\/$/, ""),
    followerCount,
  };
}

async function upsert(userId, platform, stats, error = null) {
  const data = stats
    ? {
        handle: stats.handle,
        profileUrl: stats.profileUrl,
        followerCount: stats.followerCount,
        status: "active",
        lastSyncedAt: new Date(),
        lastSyncError: null,
        updatedAt: new Date(),
      }
    : {
        status: "error",
        lastSyncedAt: new Date(),
        lastSyncError: error || "unavailable",
        updatedAt: new Date(),
      };

  await db.socialConnection.upsert({
    where: { userId_platform: { userId, platform } },
    create: {
      id: crypto.randomUUID(),
      userId,
      platform,
      verified: false,
      ...data,
      ...(stats
        ? {}
        : {
            handle:
              platform === "instagram"
                ? `@${error || "unknown"}`
                : String(error || "unknown"),
          }),
    },
    update: data,
  });
}

async function runPlatform(platform, options) {
  const hostTest =
    platform === "instagram"
      ? /instagram\.com|instagr\.am/i
      : /facebook\.com|fb\.com|fb\.watch/i;

  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform },
        select: { status: true, followerCount: true },
      },
    },
  });

  let candidates = creators.filter((u) =>
    (u.portfolioUrls || []).some((url) => hostTest.test(String(url || "")))
  );
  if (options.onlyMissing) {
    candidates = candidates.filter((u) => {
      const existing = u.socialConnections?.[0];
      return (
        !existing ||
        existing.status !== "active" ||
        existing.followerCount == null
      );
    });
  }
  if (options.limit != null && Number.isFinite(options.limit)) {
    candidates = candidates.slice(0, options.limit);
  }

  console.log(
    `\n[${platform}] creators=${creators.length} matched=${candidates.length}`
  );

  let synced = 0;
  let failed = 0;
  let skipped = 0;

  for (const user of candidates) {
    const label = user.username || user.email || user.id;
    const handle = handleFromUrls(user.portfolioUrls, platform);
    if (!handle) {
      skipped += 1;
      console.log(`· skip ${label}`);
      continue;
    }
    try {
      const stats =
        platform === "instagram"
          ? await fetchInstagram(handle)
          : await fetchFacebook(handle);
      if (!stats) {
        failed += 1;
        console.log(`✗ ${label} (${handle}) — not found`);
        await upsert(user.id, platform, null, handle);
      } else {
        synced += 1;
        console.log(`✓ ${label} ${stats.handle} → ${stats.followerCount}`);
        await upsert(user.id, platform, stats);
      }
    } catch (error) {
      failed += 1;
      console.log(`✗ ${label} — ${error.message || error}`);
      await upsert(user.id, platform, null, String(error.message || error));
    }
    if (options.delayMs > 0) await sleep(options.delayMs);
  }

  console.log(`[${platform}] synced=${synced} failed=${failed} skipped=${skipped}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const platforms =
    options.platform === "both"
      ? ["instagram", "facebook"]
      : [options.platform];

  for (const platform of platforms) {
    if (platform !== "instagram" && platform !== "facebook") {
      throw new Error(`Unknown platform: ${platform}`);
    }
    await runPlatform(platform, options);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
