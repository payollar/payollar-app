/**
 * Public X (Twitter) profile stats by username (no OAuth).
 * Uses the public fxtwitter user API.
 */

import { normalizeSocialHandle, socialHandleToUrl } from "@/lib/creator-socials";

function parseCount(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

export function xHandleFromRaw(raw) {
  return normalizeSocialHandle("x", raw).replace(/^@+/, "");
}

/**
 * @returns {{
 *  externalAccountId: string|null,
 *  handle: string,
 *  title: string|null,
 *  profileUrl: string,
 *  followerCount: number|null,
 *  followingCount: number|null,
 * } | null}
 */
export async function fetchXProfileStats(rawHandleOrUrl) {
  const handle = xHandleFromRaw(rawHandleOrUrl);
  if (!handle) throw new Error("Invalid X handle");

  const res = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(handle)}`, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
  });

  if (res.status === 404) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.message || data?.error || `X stats error (${res.status})`
    );
  }

  const user = data?.user;
  if (!user) return null;

  const screen = String(user.screen_name || handle).replace(/^@+/, "");
  return {
    externalAccountId: user.id ? String(user.id) : null,
    handle: `@${screen}`,
    title: user.name || null,
    profileUrl: socialHandleToUrl("x", screen) || `https://x.com/${screen}`,
    followerCount: parseCount(user.followers ?? user.followers_count),
    followingCount: parseCount(user.following ?? user.friends_count),
  };
}
