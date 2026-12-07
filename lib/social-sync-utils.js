import { detectSocialPlatform, parseSocialHandlesFromUrls } from "@/lib/creator-socials";

export const SYNCABLE_PLATFORMS = [
  "youtube",
  "tiktok",
  "instagram",
  "facebook",
  "x",
  "linkedin",
];

/** Platforms that have a usable profile handle in portfolioUrls. */
export function platformsPresentInUrls(urls = []) {
  const { handles } = parseSocialHandlesFromUrls(urls || []);
  return SYNCABLE_PLATFORMS.filter((platform) => Boolean(handles[platform]));
}

export function portfolioHasPlatform(urls = [], platform) {
  return (urls || []).some((url) => detectSocialPlatform(url) === platform);
}

/**
 * Decide whether a creator should be re-synced for a platform.
 * @param {{ status?: string, followerCount?: number|null, lastSyncedAt?: Date|string|null } | null} existing
 * @param {{ onlyMissing?: boolean, staleHours?: number|null }} options
 */
export function shouldSyncConnection(existing, options = {}) {
  const onlyMissing = Boolean(options.onlyMissing);
  const staleHours = Number.isFinite(options.staleHours)
    ? options.staleHours
    : null;

  if (!existing) return true;
  if (existing.status !== "active" || existing.followerCount == null) return true;
  if (onlyMissing) return false;

  if (staleHours != null) {
    if (!existing.lastSyncedAt) return true;
    const syncedAt = new Date(existing.lastSyncedAt).getTime();
    if (!Number.isFinite(syncedAt)) return true;
    const ageMs = Date.now() - syncedAt;
    return ageMs >= staleHours * 60 * 60 * 1000;
  }

  return true;
}
