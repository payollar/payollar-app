import { db } from "@/lib/prisma";
import {
  parseSocialHandlesFromUrls,
  socialHandleToUrl,
} from "@/lib/creator-socials";
import { fetchTikTokProfileStats } from "@/lib/tiktok-profile-stats";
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

/** Sync TikTok follower count for a user from portfolioUrls (no OAuth). */
export async function syncTikTokForUserId(userId) {
  if (!userId) return { success: false, error: "missing_user" };

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, portfolioUrls: true },
  });
  if (!user) return { success: false, error: "not_found" };
  if (user.role !== "CREATOR") return { success: false, error: "not_creator" };

  const { handles } = parseSocialHandlesFromUrls(user.portfolioUrls || []);
  const tiktokHandle = handles.tiktok;

  if (!tiktokHandle) {
    await db.socialConnection.updateMany({
      where: { userId: user.id, platform: "tiktok" },
      data: {
        status: "removed",
        lastSyncError: "No TikTok handle on profile",
      },
    });
    return { success: true, skipped: true, reason: "no_handle" };
  }

  try {
    const stats = await fetchTikTokProfileStats(tiktokHandle);
    if (!stats) {
      const connection = await db.socialConnection.upsert({
        where: {
          userId_platform: { userId: user.id, platform: "tiktok" },
        },
        create: {
          userId: user.id,
          platform: "tiktok",
          handle: displayHandle(tiktokHandle),
          profileUrl: socialHandleToUrl("tiktok", tiktokHandle),
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: "Profile not found",
        },
        update: {
          handle: displayHandle(tiktokHandle),
          profileUrl: socialHandleToUrl("tiktok", tiktokHandle),
          status: "error",
          lastSyncedAt: new Date(),
          lastSyncError: "Profile not found",
        },
      });
      return { success: false, error: "Profile not found", connection };
    }

    const connection = await db.socialConnection.upsert({
      where: {
        userId_platform: { userId: user.id, platform: "tiktok" },
      },
      create: {
        userId: user.id,
        platform: "tiktok",
        externalAccountId: stats.externalAccountId,
        handle: stats.handle,
        profileUrl: stats.profileUrl,
        followerCount: stats.followerCount,
        followingCount: stats.followingCount,
        hiddenFollowers: false,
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
        followingCount: stats.followingCount,
        hiddenFollowers: false,
        status: "active",
        lastSyncedAt: new Date(),
        lastSyncError: null,
      },
    });

    return { success: true, connection };
  } catch (error) {
    const message = error?.message || "TikTok sync failed";
    const connection = await db.socialConnection.upsert({
      where: {
        userId_platform: { userId: user.id, platform: "tiktok" },
      },
      create: {
        userId: user.id,
        platform: "tiktok",
        handle: displayHandle(tiktokHandle),
        profileUrl: socialHandleToUrl("tiktok", tiktokHandle),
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

export async function syncTikTokForAllCreators(options = {}) {
  const delayMs = Number.isFinite(options.delayMs) ? options.delayMs : 200;
  const limit = Number.isFinite(options.limit) ? options.limit : null;

  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform: "tiktok" },
        select: {
          id: true,
          status: true,
          followerCount: true,
          lastSyncedAt: true,
        },
      },
    },
  });

  const candidates = creators.filter((user) => {
    if (!portfolioHasPlatform(user.portfolioUrls, "tiktok")) return false;
    return shouldSyncConnection(user.socialConnections?.[0], options);
  });

  const queue = limit != null ? candidates.slice(0, limit) : candidates;
  const summary = {
    scanned: creators.length,
    withTikTok: candidates.length,
    attempted: queue.length,
    synced: 0,
    skipped: 0,
    failed: 0,
    results: [],
  };

  for (const user of queue) {
    const result = await syncTikTokForUserId(user.id);
    summary.results.push({
      userId: user.id,
      email: user.email,
      username: user.username,
      success: Boolean(result.success),
      skipped: Boolean(result.skipped),
      error: result.error || null,
      followerCount: result.connection?.followerCount ?? null,
    });
    if (result.skipped) summary.skipped += 1;
    else if (result.success) summary.synced += 1;
    else summary.failed += 1;
    if (delayMs > 0) await sleep(delayMs);
  }

  return summary;
}
