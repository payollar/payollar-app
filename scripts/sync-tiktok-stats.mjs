/**
 * Backfill TikTok follower counts for creators who already have a TikTok URL.
 *
 * Usage:
 *   node --env-file=.env scripts/sync-tiktok-stats.mjs
 *   node --env-file=.env scripts/sync-tiktok-stats.mjs --only-missing
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = String(process.env.TIKTOK_STATS_URL || "https://countik.com/api/exist")
  .trim()
  .replace(/\/$/, "");

function parseArgs(argv) {
  const options = { onlyMissing: false, limit: null, delayMs: 200 };
  for (const arg of argv) {
    if (arg === "--only-missing") options.onlyMissing = true;
    else if (arg.startsWith("--limit=")) options.limit = Number(arg.slice(8));
    else if (arg.startsWith("--delay=")) options.delayMs = Number(arg.slice(8));
  }
  return options;
}

function hasTikTok(urls = []) {
  return urls.some((raw) => /tiktok\.com/i.test(String(raw || "")));
}

function tiktokHandleFromUrls(urls = []) {
  for (const raw of urls) {
    try {
      const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const parsed = new URL(withProto);
      if (!parsed.hostname.includes("tiktok.com")) continue;
      const parts = parsed.pathname.split("/").filter(Boolean);
      const at = parts.find((p) => p.startsWith("@"));
      return (at || parts[0] || "").replace(/^@/, "");
    } catch {
      /* continue */
    }
  }
  return "";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchTikTok(handle) {
  const res = await fetch(`${BASE}/${encodeURIComponent(handle)}`, {
    headers: {
      Accept: "application/json,text/plain,*/*",
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Referer: "https://countik.com/",
      Origin: "https://countik.com",
    },
  });
  if (res.status === 404) return null;
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`non-JSON response (${res.status})`);
  }
  if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`);
  if (!data) return null;
  return {
    externalAccountId: data.id ? String(data.id) : null,
    handle: `@${String(data.uniqueId || handle).replace(/^@/, "")}`,
    profileUrl: `https://www.tiktok.com/@${String(data.uniqueId || handle).replace(/^@/, "")}`,
    followerCount: Number.isFinite(Number(data.followerCount))
      ? Math.round(Number(data.followerCount))
      : null,
    followingCount: Number.isFinite(Number(data.followingCount))
      ? Math.round(Number(data.followingCount))
      : null,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  console.log("Scanning creators for TikTok links…");

  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform: "tiktok" },
        select: { id: true, status: true, followerCount: true },
      },
    },
  });

  let candidates = creators.filter((u) => hasTikTok(u.portfolioUrls || []));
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
    `Creators: ${creators.length} · with TikTok: ${candidates.length}`
  );

  let synced = 0;
  let failed = 0;
  let skipped = 0;

  for (const user of candidates) {
    const handle = tiktokHandleFromUrls(user.portfolioUrls || []);
    const label = user.username || user.email || user.id;
    if (!handle) {
      skipped += 1;
      console.log(`· skip ${label} (no parseable handle)`);
      continue;
    }

    try {
      const stats = await fetchTikTok(handle);
      if (!stats) {
        failed += 1;
        console.log(`✗ ${label} (@${handle}) — not found`);
        await db.socialConnection.upsert({
          where: { userId_platform: { userId: user.id, platform: "tiktok" } },
          create: {
            id: crypto.randomUUID(),
            userId: user.id,
            platform: "tiktok",
            handle: `@${handle}`,
            status: "error",
            lastSyncedAt: new Date(),
            lastSyncError: "Profile not found",
            updatedAt: new Date(),
          },
          update: {
            status: "error",
            lastSyncedAt: new Date(),
            lastSyncError: "Profile not found",
            updatedAt: new Date(),
          },
        });
      } else {
        await db.socialConnection.upsert({
          where: { userId_platform: { userId: user.id, platform: "tiktok" } },
          create: {
            id: crypto.randomUUID(),
            userId: user.id,
            platform: "tiktok",
            externalAccountId: stats.externalAccountId,
            handle: stats.handle,
            profileUrl: stats.profileUrl,
            followerCount: stats.followerCount,
            followingCount: stats.followingCount,
            verified: false,
            status: "active",
            lastSyncedAt: new Date(),
            lastSyncError: null,
            updatedAt: new Date(),
          },
          update: {
            externalAccountId: stats.externalAccountId,
            handle: stats.handle,
            profileUrl: stats.profileUrl,
            followerCount: stats.followerCount,
            followingCount: stats.followingCount,
            status: "active",
            lastSyncedAt: new Date(),
            lastSyncError: null,
            updatedAt: new Date(),
          },
        });
        synced += 1;
        console.log(`✓ ${label} ${stats.handle} → ${stats.followerCount ?? "?"}`);
      }
    } catch (error) {
      failed += 1;
      console.log(`✗ ${label} — ${error.message || error}`);
    }

    if (options.delayMs > 0) await sleep(options.delayMs);
  }

  console.log("\nDone.");
  console.log(`synced=${synced} failed=${failed} skipped=${skipped}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
