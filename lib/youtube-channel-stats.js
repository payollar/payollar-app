/**
 * YouTube Data API v3 — channel / subscriber stats via API key.
 * Public channels: forHandle / id (no OAuth).
 */

import { normalizeSocialHandle, socialHandleToUrl } from "@/lib/creator-socials";

function youtubeApiKey() {
  return String(process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}

function parseCount(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

/** Strip @ and resolve a usable forHandle / channel id from stored handle or URL. */
export function youtubeLookupFromHandle(raw) {
  const cleaned = normalizeSocialHandle("youtube", raw);
  if (!cleaned) return null;

  // UC… channel ids
  if (/^UC[\w-]{20,}$/i.test(cleaned)) {
    return { kind: "id", value: cleaned };
  }

  const handle = cleaned.replace(/^@/, "");
  if (!handle) return null;
  return { kind: "handle", value: handle };
}

/**
 * Fetch public channel stats.
 * @returns {{
 *   externalAccountId: string,
 *   handle: string,
 *   title: string|null,
 *   profileUrl: string,
 *   followerCount: number|null,
 *   hiddenFollowers: boolean,
 *   videoCount: number|null,
 *   viewCount: number|null,
 * } | null}
 */
export async function fetchYouTubeChannelStats(rawHandleOrUrl) {
  const apiKey = youtubeApiKey();
  if (!apiKey) {
    throw new Error("YOUTUBE_API_KEY is not configured");
  }

  const lookup = youtubeLookupFromHandle(rawHandleOrUrl);
  if (!lookup) {
    throw new Error("Invalid YouTube handle");
  }

  const params = new URLSearchParams({
    part: "snippet,statistics",
    key: apiKey,
  });
  if (lookup.kind === "id") {
    params.set("id", lookup.value);
  } else {
    params.set("forHandle", lookup.value);
  }

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?${params.toString()}`,
    { cache: "no-store" }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.message || `YouTube API error (${res.status})`;
    throw new Error(message);
  }

  const item = data?.items?.[0];
  if (!item) return null;

  const customUrl = String(item.snippet?.customUrl || "").replace(/^@/, "");
  const handle = customUrl || (lookup.kind === "handle" ? lookup.value : item.id);
  const hidden = Boolean(item.statistics?.hiddenSubscriberCount);
  const followerCount = hidden
    ? null
    : parseCount(item.statistics?.subscriberCount);

  return {
    externalAccountId: item.id,
    handle: handle ? (handle.startsWith("@") ? handle : `@${handle}`) : null,
    title: item.snippet?.title || null,
    profileUrl:
      socialHandleToUrl("youtube", handle || lookup.value) ||
      `https://www.youtube.com/channel/${item.id}`,
    followerCount,
    hiddenFollowers: hidden,
    videoCount: parseCount(item.statistics?.videoCount),
    viewCount: parseCount(item.statistics?.viewCount),
  };
}
