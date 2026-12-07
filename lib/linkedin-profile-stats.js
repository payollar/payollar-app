/**
 * Public LinkedIn follower counts (no OAuth).
 * Works best for company pages. Personal profiles often hide exact counts.
 */

import { normalizeSocialHandle, socialHandleToUrl } from "@/lib/creator-socials";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

export function linkedInPathFromRaw(raw) {
  const cleaned = normalizeSocialHandle("linkedin", raw);
  return cleaned ? cleaned.replace(/^\/+/, "") : "";
}

function extractLinkedInFollowers(html) {
  if (!html) return null;

  const ogExact = html.match(
    /([\d,]+)\s+followers\s+on\s+LinkedIn/i
  );
  if (ogExact?.[1]) return parseCount(ogExact[1]);

  const ogDesc = html.match(
    /property="og:description" content="([^"]+)"/i
  );
  if (ogDesc?.[1]) {
    const fromOg = ogDesc[1].match(/([\d,]+)\s+followers/i);
    if (fromOg?.[1]) return parseCount(fromOg[1]);
  }

  // Company pages sometimes embed the count elsewhere
  const embedded = html.match(/"followerCount"\s*:\s*(\d+)/i);
  if (embedded?.[1]) return parseCount(embedded[1]);

  return null;
}

/**
 * @returns {{
 *  externalAccountId: string|null,
 *  handle: string,
 *  title: string|null,
 *  profileUrl: string,
 *  followerCount: number|null,
 * } | null}
 */
export async function fetchLinkedInProfileStats(rawHandleOrUrl) {
  const path = linkedInPathFromRaw(rawHandleOrUrl);
  if (!path) throw new Error("Invalid LinkedIn profile");

  const profileUrl = /^https?:\/\//i.test(String(rawHandleOrUrl || "").trim())
    ? String(rawHandleOrUrl).trim().replace(/\/$/, "")
    : socialHandleToUrl("linkedin", path);

  const res = await fetch(profileUrl, {
    cache: "no-store",
    redirect: "follow",
    headers: {
      "User-Agent": UA,
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
    },
  });

  const html = await res.text();
  if (!res.ok && res.status !== 200) {
    throw new Error(`LinkedIn profile error (${res.status})`);
  }

  const followerCount = extractLinkedInFollowers(html);
  if (followerCount == null) {
    // Personal profiles often don't expose a public follower count
    if (path.startsWith("in/")) {
      throw new Error(
        "LinkedIn personal profiles usually hide public follower counts"
      );
    }
    return null;
  }

  const titleMatch = html.match(/property="og:title" content="([^"]+)"/i);

  return {
    externalAccountId: null,
    handle: path,
    title: titleMatch?.[1]?.split("|")[0]?.trim() || null,
    profileUrl,
    followerCount,
  };
}
