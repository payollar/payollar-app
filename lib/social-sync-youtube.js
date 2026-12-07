import { db } from "@/lib/prisma";
import {
  parseSocialHandlesFromUrls,
  socialHandleToUrl,
} from "@/lib/creator-socials";
import { fetchYouTubeChannelStats } from "@/lib/youtube-channel-stats";
import {
  portfolioHasPlatform,
  shouldSyncConnection,
} from "@/lib/social-sync-utils";

function displayHandle(handle) {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Sync YouTube stats for a user id from their portfolioUrls. */
export async function syncYouTubeForUserId(userId) {
  if (!userId) return { success: false, error: "missing_user" };

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, portfolioUrls: true },
  });
  if (!user) return { success: false, error: "not_found" };
  if (user.role !== "CREATOR") return { success: false, error: "not_creator" };

  const { handles } = parseSocialHandlesFromUrls(user.portfolioUrls || []);
  const youtubeHandle = handles.youtube;

  if (!youtubeHandle) {
    await db.socialConnection.updateMany({
      where: { userId: user.id, platform: "youtube" },
      data: {
        status: "removed",
        lastSyncError: "No YouTube handle on profile",
      },
    });
    return { success: true, skipped: true, reason: "no_handle" };
  }

  try {
    const stats = await fetchYouTubeChannelStats(youtubeHandle);
    if (!stats) {
      const connection = await db.socialConnection.upsert({
        where: {
          userId_platform: { userId: user.id, platform: "youtube" },
        },
        create: {
          userId: user.id,
          platform: "youtube",
          handle: displayHandle(youtubeHandle),
          profileUrl: socialHandleToUrl("youtube", youtubeHandle),
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: "Channel not found",
        },
        update: {
          handle: displayHandle(youtubeHandle),
          profileUrl: socialHandleToUrl("youtube", youtubeHandle),
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: "Channel not found",
        },
      });
      return { success: false, error: "Channel not found", connection };
    }

    const connection = await db.socialConnection.upsert({
      where: {
        userId_platform: { userId: user.id, platform: "youtube" },
      },
      create: {
        userId: user.id,
        platform: "youtube",
        externalAccountId: stats.externalAccountId,
        handle: stats.handle,
        profileUrl: stats.profileUrl,
        followerCount: stats.followerCount,
        viewCount: stats.viewCount ?? null,
        hiddenFollowers: stats.hiddenFollowers,
        verified: false,
        status: "active",
        lastSyncedAt: new Date(),
        lastSyncError: null,
      },
      update: {
        externalAccountId: stats.externalAccountId,
        handle: stats.handle,
        profileUrl: stats.profileUrl,
        followerCount: stats.followerCount,
        viewCount: stats.viewCount ?? null,
        hiddenFollowers: stats.hiddenFollowers,
        status: "active",
        lastSyncedAt: new Date(),
        lastSyncError: null,
      },
    });

    return { success: true, connection };
  } catch (error) {
    const message = error?.message || "YouTube sync failed";
    const connection = await db.socialConnection.upsert({
      where: {
        userId_platform: { userId: user.id, platform: "youtube" },
      },
      create: {
        userId: user.id,
        platform: "youtube",
        handle: displayHandle(youtubeHandle),
        profileUrl: socialHandleToUrl("youtube", youtubeHandle),
        status: "error",
        lastSyncedAt: new Date(),
        lastSyncError: message,
      },
      update: {
        status: "error",
        lastSyncedAt: new Date(),
        lastSyncError: message,
      },
    });
    return { success: false, error: message, connection };
  }
}

/**
 * Backfill / refresh YouTube stats for creators who already have a YouTube URL.
 * @param {{ onlyMissing?: boolean, staleHours?: number|null, delayMs?: number, limit?: number }} [options]
 */
export async function syncYouTubeForAllCreators(options = {}) {
  const delayMs = Number.isFinite(options.delayMs) ? options.delayMs : 120;
  const limit = Number.isFinite(options.limit) ? options.limit : null;

  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      name: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform: "youtube" },
        select: { id: true, status: true, followerCount: true, lastSyncedAt: true },
      },
    },
  });

  const candidates = creators.filter((user) => {
    if (!portfolioHasPlatform(user.portfolioUrls, "youtube")) return false;
    return shouldSyncConnection(user.socialConnections?.[0], options);
  });

  const queue = limit != null ? candidates.slice(0, limit) : candidates;
  const summary = {
    scanned: creators.length,
    withYoutube: candidates.length,
    attempted: queue.length,
    synced: 0,
    skipped: 0,
    failed: 0,
    results: [],
  };

  for (const user of queue) {
    const result = await syncYouTubeForUserId(user.id);
    const row = {
      userId: user.id,
      email: user.email,
      username: user.username,
      success: Boolean(result.success),
      skipped: Boolean(result.skipped),
      error: result.error || null,
      followerCount: result.connection?.followerCount ?? null,
    };
    summary.results.push(row);
    if (result.skipped) summary.skipped += 1;
    else if (result.success) summary.synced += 1;
    else summary.failed += 1;

    if (delayMs > 0) await sleep(delayMs);
  }

  return summary;
}
