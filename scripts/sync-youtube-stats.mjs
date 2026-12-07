/**
 * Backfill YouTube subscriber counts for creators who already have a YouTube URL.
 *
 * Usage:
 *   node --env-file=.env scripts/sync-youtube-stats.mjs
 *   node --env-file=.env scripts/sync-youtube-stats.mjs --only-missing
 *   node --env-file=.env scripts/sync-youtube-stats.mjs --limit=20
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const YT_HOSTS = ["youtube.com", "youtu.be"];

function parseArgs(argv) {
  const options = { onlyMissing: false, limit: null, delayMs: 120 };
  for (const arg of argv) {
    if (arg === "--only-missing") options.onlyMissing = true;
    else if (arg.startsWith("--limit=")) options.limit = Number(arg.slice(8));
    else if (arg.startsWith("--delay=")) options.delayMs = Number(arg.slice(8));
  }
  return options;
}

function hasYouTube(urls = []) {
  return urls.some((raw) => {
    try {
      const host = new URL(raw).hostname.replace(/^www\./, "");
      return YT_HOSTS.some((h) => host.includes(h));
    } catch {
      return /youtube\.com|youtu\.be/i.test(String(raw || ""));
    }
  });
}

function youtubeHandleFromUrls(urls = []) {
  for (const raw of urls) {
    try {
      const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const parsed = new URL(withProto);
      const host = parsed.hostname.replace(/^www\./, "");
      if (!YT_HOSTS.some((h) => host.includes(h))) continue;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts[0]?.startsWith("@")) return parts[0];
      if (parts[0] === "c" || parts[0] === "channel" || parts[0] === "user") {
        return parts[1] || "";
      }
      return parts[0] || "";
    } catch {
      /* continue */
    }
  }
  return "";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchYouTube(handleOrId, apiKey) {
  const cleaned = String(handleOrId || "").trim().replace(/^@+/, "");
  if (!cleaned) return null;

  const params = new URLSearchParams({
    part: "snippet,statistics",
    key: apiKey,
  });
  if (/^UC[\w-]{20,}$/i.test(cleaned)) params.set("id", cleaned);
  else params.set("forHandle", cleaned);

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?${params.toString()}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `YouTube API ${res.status}`);
  }
  const item = data?.items?.[0];
  if (!item) return null;

  const customUrl = String(item.snippet?.customUrl || "").replace(/^@/, "");
  const hidden = Boolean(item.statistics?.hiddenSubscriberCount);
  const followerCount = hidden
    ? null
    : Number.isFinite(Number(item.statistics?.subscriberCount))
      ? Math.round(Number(item.statistics.subscriberCount))
      : null;

  return {
    externalAccountId: item.id,
    handle: customUrl ? `@${customUrl}` : cleaned.startsWith("@") ? cleaned : `@${cleaned}`,
    profileUrl: customUrl
      ? `https://www.youtube.com/@${customUrl}`
      : `https://www.youtube.com/channel/${item.id}`,
    followerCount,
    hiddenFollowers: hidden,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const apiKey = String(process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    console.error("Missing YOUTUBE_API_KEY in env");
    process.exit(1);
  }

  console.log("Scanning creators for YouTube links…");
  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform: "youtube" },
        select: { id: true, status: true, followerCount: true },
      },
    },
  });

  let candidates = creators.filter((u) => hasYouTube(u.portfolioUrls || []));
  if (options.onlyMissing) {
    candidates = candidates.filter((u) => {
      const existing = u.socialConnections?.[0];
      return !existing || existing.status !== "active" || existing.followerCount == null;
    });
  }
  if (options.limit != null && Number.isFinite(options.limit)) {
    candidates = candidates.slice(0, options.limit);
  }

  console.log(
    `Creators: ${creators.length} · with YouTube: ${candidates.length} (processing ${candidates.length})`
  );

  let synced = 0;
  let failed = 0;
  let skipped = 0;

  for (const user of candidates) {
    const handle = youtubeHandleFromUrls(user.portfolioUrls || []);
    const label = user.username || user.email || user.id;
    if (!handle) {
      skipped += 1;
      console.log(`· skip ${label} (no parseable handle)`);
      continue;
    }

    try {
      const stats = await fetchYouTube(handle, apiKey);
      if (!stats) {
        failed += 1;
        console.log(`✗ ${label} (@${handle.replace(/^@/, "")}) — channel not found`);
        await db.socialConnection.upsert({
          where: { userId_platform: { userId: user.id, platform: "youtube" } },
          create: {
            id: crypto.randomUUID(),
            userId: user.id,
            platform: "youtube",
            handle: handle.startsWith("@") ? handle : `@${handle}`,
            status: "error",
            lastSyncedAt: new Date(),
            lastSyncError: "Channel not found",
            updatedAt: new Date(),
          },
          update: {
            status: "error",
            lastSyncedAt: new Date(),
            lastSyncError: "Channel not found",
            updatedAt: new Date(),
          },
        });
      } else {
        await db.socialConnection.upsert({
          where: { userId_platform: { userId: user.id, platform: "youtube" } },
          create: {
            id: crypto.randomUUID(),
            userId: user.id,
            platform: "youtube",
            externalAccountId: stats.externalAccountId,
            handle: stats.handle,
            profileUrl: stats.profileUrl,
            followerCount: stats.followerCount,
            hiddenFollowers: stats.hiddenFollowers,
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
            hiddenFollowers: stats.hiddenFollowers,
            status: "active",
            lastSyncedAt: new Date(),
            lastSyncError: null,
            updatedAt: new Date(),
          },
        });
        synced += 1;
        console.log(
          `✓ ${label} ${stats.handle} → ${
            stats.hiddenFollowers ? "hidden" : stats.followerCount ?? "?"
          }`
        );
      }
    } catch (error) {
      failed += 1;
      console.log(`✗ ${label} — ${error.message || error}`);
      await db.socialConnection.upsert({
        where: { userId_platform: { userId: user.id, platform: "youtube" } },
        create: {
          id: crypto.randomUUID(),
          userId: user.id,
          platform: "youtube",
          handle: handle.startsWith("@") ? handle : `@${handle}`,
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: String(error.message || error),
          updatedAt: new Date(),
        },
        update: {
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: String(error.message || error),
          updatedAt: new Date(),
        },
      });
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
