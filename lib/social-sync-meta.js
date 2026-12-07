import { db } from "@/lib/prisma";
import {
  parseSocialHandlesFromUrls,
  socialHandleToUrl,
} from "@/lib/creator-socials";
import {
  fetchFacebookPageStats,
  fetchInstagramProfileStats,
} from "@/lib/meta-profile-stats";
import { fetchXProfileStats } from "@/lib/x-profile-stats";
import { fetchLinkedInProfileStats } from "@/lib/linkedin-profile-stats";
import {
  portfolioHasPlatform,
  shouldSyncConnection,
} from "@/lib/social-sync-utils";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const FETCHERS = {
  instagram: fetchInstagramProfileStats,
  facebook: fetchFacebookPageStats,
  x: fetchXProfileStats,
  linkedin: fetchLinkedInProfileStats,
};

function displayHandle(platform, handle) {
  if (!handle) return null;
  if (platform === "instagram" || platform === "x") {
    return handle.startsWith("@") ? handle : `@${handle}`;
  }
  return handle;
}

async function upsertConnection(userId, platform, payload) {
  return db.socialConnection.upsert({
    where: { userId_platform: { userId, platform } },
    create: {
      userId,
      platform,
      ...payload,
      updatedAt: new Date(),
    },
    update: {
      ...payload,
      updatedAt: new Date(),
    },
  });
}

async function syncPlatformForUserId(userId, platform) {
  if (!userId) return { success: false, error: "missing_user" };
  const fetchStats = FETCHERS[platform];
  if (!fetchStats) return { success: false, error: "unsupported_platform" };

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, portfolioUrls: true },
  });
  if (!user) return { success: false, error: "not_found" };
  if (user.role !== "CREATOR") return { success: false, error: "not_creator" };

  const { handles } = parseSocialHandlesFromUrls(user.portfolioUrls || []);
  const handle = handles[platform];

  if (!handle) {
    await db.socialConnection.updateMany({
      where: { userId: user.id, platform },
      data: {
        status: "removed",
        lastSyncError: `No ${platform} handle on profile`,
      },
    });
    return { success: true, skipped: true, reason: "no_handle" };
  }

  try {
    const stats = await fetchStats(handle);

    if (!stats) {
      const connection = await upsertConnection(user.id, platform, {
        handle: displayHandle(platform, handle),
        profileUrl: socialHandleToUrl(platform, handle),
        status: "error",
        lastSyncedAt: new Date(),
        lastSyncError: "Profile not found or count unavailable",
      });
      return { success: false, error: "Profile not found", connection };
    }

    const connection = await upsertConnection(user.id, platform, {
      externalAccountId: stats.externalAccountId || null,
      handle: displayHandle(platform, stats.handle || handle),
      profileUrl: stats.profileUrl,
      followerCount: stats.followerCount,
      followingCount: stats.followingCount ?? null,
      hiddenFollowers: false,
      verified: false,
      status: "active",
      lastSyncedAt: new Date(),
      lastSyncError: null,
    });

    return { success: true, connection };
  } catch (error) {
    const message = error?.message || `${platform} sync failed`;
    const connection = await upsertConnection(user.id, platform, {
      handle: displayHandle(platform, handle),
      profileUrl: socialHandleToUrl(platform, handle),
      status: "error",
      lastSyncedAt: new Date(),
      lastSyncError: message,
    });
    return { success: false, error: message, connection };
  }
}

export async function syncInstagramForUserId(userId) {
  return syncPlatformForUserId(userId, "instagram");
}

export async function syncFacebookForUserId(userId) {
  return syncPlatformForUserId(userId, "facebook");
}

export async function syncXForUserId(userId) {
  return syncPlatformForUserId(userId, "x");
}

export async function syncLinkedInForUserId(userId) {
  return syncPlatformForUserId(userId, "linkedin");
}

async function syncPlatformForAllCreators(platform, options = {}) {
  const delayMs = Number.isFinite(options.delayMs) ? options.delayMs : 400;
  const limit = Number.isFinite(options.limit) ? options.limit : null;

  const creators = await db.user.findMany({
    where: { role: "CREATOR" },
    select: {
      id: true,
      email: true,
      username: true,
      portfolioUrls: true,
      socialConnections: {
        where: { platform },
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
    if (!portfolioHasPlatform(user.portfolioUrls, platform)) return false;
    return shouldSyncConnection(user.socialConnections?.[0], options);
  });

  const queue = limit != null ? candidates.slice(0, limit) : candidates;
  const summary = {
    scanned: creators.length,
    matched: candidates.length,
    attempted: queue.length,
    synced: 0,
    skipped: 0,
    failed: 0,
    results: [],
  };

  for (const user of queue) {
    const result = await syncPlatformForUserId(user.id, platform);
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

export async function syncInstagramForAllCreators(options = {}) {
  return syncPlatformForAllCreators("instagram", options);
}

export async function syncFacebookForAllCreators(options = {}) {
  return syncPlatformForAllCreators("facebook", options);
}

export async function syncXForAllCreators(options = {}) {
  return syncPlatformForAllCreators("x", options);
}

export async function syncLinkedInForAllCreators(options = {}) {
  return syncPlatformForAllCreators("linkedin", options);
}
