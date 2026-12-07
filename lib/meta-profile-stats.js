/**
 * Public Instagram / Facebook audience counts (no OAuth).
 * Best-effort HTML lookups — fragile if Meta changes pages.
 */

import {
  normalizeSocialHandle,
  socialHandleToUrl,
} from "@/lib/creator-socials";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseCount(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value);
  }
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

function collectCookies(response) {
  const cookies = [];
  if (typeof response.headers.getSetCookie === "function") {
    for (const line of response.headers.getSetCookie()) {
      const part = String(line || "").split(";")[0];
      if (part) cookies.push(part);
    }
    return cookies;
  }
  const single = response.headers.get("set-cookie");
  if (!single) return cookies;
  // Best-effort single-header parse
  for (const chunk of String(single).split(/,(?=[^;]+?=)/)) {
    const part = chunk.split(";")[0].trim();
    if (part.includes("=")) cookies.push(part);
  }
  return cookies;
}

function mergeCookieHeader(existing, additions) {
  const map = new Map();
  for (const part of String(existing || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const i = part.indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const part of additions) {
    const i = part.indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function fetchHtml(url, { cookie = "", referer = "", extraHeaders = {} } = {}) {
  const headers = {
    "User-Agent": UA,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": referer ? "same-origin" : "none",
    "Sec-Fetch-User": "?1",
    ...extraHeaders,
  };
  if (cookie) headers.Cookie = cookie;
  if (referer) headers.Referer = referer;

  const res = await fetch(url, { headers, cache: "no-store", redirect: "follow" });
  const html = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    url: res.url,
    html,
    cookies: collectCookies(res),
  };
}

function extractInstagramFollowers(html) {
  if (!html) return null;
  const exact = html.match(/"follower_count"\s*:\s*(\d+)/);
  if (exact) return parseCount(exact[1]);

  const meta = html.match(
    /content="([^"]*?([\d.,]+[KkMmBb]?)\s*Followers[^"]*)"/i
  );
  if (meta?.[2]) return parseCount(meta[2]);

  const plain = html.match(/([\d.,]+[KkMmBb]?)\s*Followers/i);
  if (plain?.[1]) return parseCount(plain[1]);

  return null;
}

function extractFacebookFollowers(html) {
  if (!html) return null;
  const exact = html.match(/"follower_count"\s*:\s*(\d+)/);
  if (exact) return parseCount(exact[1]);

  const likes = html.match(/"likers_count"\s*:\s*(\d+)/);
  if (likes) return parseCount(likes[1]);

  const text = html.match(/([\d.,]+)\s*Followers/i);
  if (text?.[1]) return parseCount(text[1]);

  const approx = html.match(/([\d.,]+[KkMmBb]?)\s*followers/i);
  if (approx?.[1]) return parseCount(approx[1]);

  return null;
}

export function instagramHandleFromRaw(raw) {
  return normalizeSocialHandle("instagram", raw).replace(/^@+/, "");
}

export function facebookHandleFromRaw(raw) {
  const cleaned = normalizeSocialHandle("facebook", raw);
  if (!cleaned) return "";
  // Drop query-style ids into a usable path segment when possible
  if (/^profile\.php/i.test(cleaned)) return cleaned;
  return cleaned.replace(/^\/+/, "");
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
export async function fetchInstagramProfileStats(rawHandleOrUrl) {
  const handle = instagramHandleFromRaw(rawHandleOrUrl);
  if (!handle) throw new Error("Invalid Instagram handle");

  const home = await fetchHtml("https://www.instagram.com/");
  let cookie = mergeCookieHeader("", home.cookies);

  const profile = await fetchHtml(`https://www.instagram.com/${encodeURIComponent(handle)}/`, {
    cookie,
    referer: "https://www.instagram.com/",
  });
  cookie = mergeCookieHeader(cookie, profile.cookies);

  if (!profile.ok && profile.status !== 200) {
    throw new Error(`Instagram profile error (${profile.status})`);
  }

  const followerCount = extractInstagramFollowers(profile.html);
  if (followerCount == null) {
    // Login wall / blocked
    if (/login/i.test(profile.html.slice(0, 4000)) && !/"follower_count"/i.test(profile.html)) {
      throw new Error("Instagram blocked the public lookup (login wall)");
    }
    return null;
  }

  const titleMatch = profile.html.match(/og:title" content="([^"]+)"/i);
  const idMatch = profile.html.match(/"profile_id"\s*:\s*"?(\d+)"?/);

  return {
    externalAccountId: idMatch?.[1] || null,
    handle: `@${handle}`,
    title: titleMatch?.[1]?.split("•")[0]?.trim() || null,
    profileUrl: socialHandleToUrl("instagram", handle),
    followerCount,
  };
}

/**
 * Facebook Pages (not personal profiles).
 */
export async function fetchFacebookPageStats(rawHandleOrUrl) {
  const handle = facebookHandleFromRaw(rawHandleOrUrl);
  if (!handle) throw new Error("Invalid Facebook page");

  const profileUrl = /^https?:\/\//i.test(String(rawHandleOrUrl || "").trim())
    ? String(rawHandleOrUrl).trim()
    : socialHandleToUrl("facebook", handle);

  const page = await fetchHtml(profileUrl.includes("facebook.com") ? profileUrl : `https://www.facebook.com/${handle}`, {
    extraHeaders: {
      "Sec-Ch-Ua": '"Chromium";v="131", "Not_A Brand";v="24"',
      "Sec-Ch-Ua-Mobile": "?0",
      "Sec-Ch-Ua-Platform": '"macOS"',
    },
  });

  if (!page.ok && page.status !== 200) {
    throw new Error(`Facebook page error (${page.status})`);
  }

  const followerCount = extractFacebookFollowers(page.html);
  if (followerCount == null) {
    if (/checkpoint|login/i.test(page.html.slice(0, 3000))) {
      throw new Error("Facebook blocked the public lookup");
    }
    return null;
  }

  const titleMatch =
    page.html.match(/property="og:title" content="([^"]+)"/i) ||
    page.html.match(/"name"\s*:\s*"([^"]+)"/);
  const idMatch =
    page.html.match(/"pageID"\s*:\s*"(\d+)"/) ||
    page.html.match(/"page_id"\s*:\s*"(\d+)"/);

  return {
    externalAccountId: idMatch?.[1] || null,
    handle: handle.startsWith("@") ? handle : handle,
    title: titleMatch?.[1] || null,
    profileUrl: profileUrl.replace(/\/$/, ""),
    followerCount,
  };
}
