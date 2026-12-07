/**
 * Public TikTok profile stats by username (no OAuth).
 *
 * Uses a public lookup endpoint so we can display follower counts the same
 * way as YouTube API-key sync. This is unofficial and may need a provider
 * swap later; set TIKTOK_STATS_URL if you want to override the base.
 */

import { normalizeSocialHandle, socialHandleToUrl } from "@/lib/creator-socials";

function parseCount(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

function statsBaseUrl() {
  return String(
    process.env.TIKTOK_STATS_URL || "https://countik.com/api/exist"
  )
    .trim()
    .replace(/\/$/, "");
}

export function tiktokHandleFromRaw(raw) {
  const cleaned = normalizeSocialHandle("tiktok", raw);
  return cleaned ? cleaned.replace(/^@+/, "") : "";
}

/**
 * @returns {{
 *   externalAccountId: string|null,
 *   handle: string,
 *   title: string|null,
 *   profileUrl: string,
 *   followerCount: number|null,
 *   followingCount: number|null,
 *   likesCount: number|null,
 *   videoCount: number|null,
 * } | null}
 */
export async function fetchTikTokProfileStats(rawHandleOrUrl) {
  const handle = tiktokHandleFromRaw(rawHandleOrUrl);
  if (!handle) throw new Error("Invalid TikTok handle");

  const url = `${statsBaseUrl()}/${encodeURIComponent(handle)}`;
  const res = await fetch(url, {
    cache: "no-store",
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
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(
      `TikTok stats returned non-JSON (${res.status}). Provider may be blocked.`
    );
  }
  if (!res.ok) {
    throw new Error(
      (data && (data.message || data.error)) ||
        `TikTok stats error (${res.status})`
    );
  }
  if (!data || (!data.uniqueId && !data.id && data.followerCount == null)) {
    return null;
  }

  const uniqueId = String(data.uniqueId || handle).replace(/^@+/, "");
  return {
    externalAccountId: data.id ? String(data.id) : null,
    handle: `@${uniqueId}`,
    title: data.nickname || null,
    profileUrl: socialHandleToUrl("tiktok", uniqueId),
    followerCount: parseCount(data.followerCount),
    followingCount: parseCount(data.followingCount),
    likesCount: parseCount(data.heartCount ?? data.likeCount),
    videoCount: parseCount(data.videoCount),
  };
}
