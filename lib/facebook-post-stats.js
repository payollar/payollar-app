/**
 * Public Facebook post/reel/video engagement (best-effort).
 *
 * Meta often gates full SSR behind bot checks. When HTML is available we parse:
 * - views: play_count / video_view_count (when Meta exposes them)
 * - likes: unified_reactors / reaction_count
 * - comments: total_comment_count
 * - shares: share_count / share_count_reduced
 *
 * Optional: FACEBOOK_COOKIES for a warmer logged-in-ish session.
 * Reach is Insights-only and stays null.
 */

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseCount(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 0 ? Math.round(value) : null;
  }
  const raw = String(value).trim().replace(/,/g, "").toUpperCase();
  const match = raw.match(/^([\d.]+)\s*([KMB])?/);
  if (!match) {
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  let n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  if (match[2] === "K") n *= 1e3;
  if (match[2] === "M") n *= 1e6;
  if (match[2] === "B") n *= 1e9;
  const rounded = Math.round(n);
  return rounded > 0 ? rounded : null;
}

function envCookies() {
  return String(process.env.FACEBOOK_COOKIES || "").trim();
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
  for (const chunk of String(single).split(/,(?=[^;]+?=)/)) {
    const part = chunk.split(";")[0].trim();
    if (part.includes("=")) cookies.push(part);
  }
  return cookies;
}

function mergeCookieHeader(existing, additions = []) {
  const map = new Map();
  for (const part of String(existing || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const i = part.indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const part of additions) {
    const i = String(part).indexOf("=");
    if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

export function normalizeFacebookPostUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  let value = trimmed;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;

  let u;
  try {
    u = new URL(value);
  } catch {
    return trimmed;
  }

  // Drop tracking junk
  [
    "__cft__[0]",
    "__tn__",
    "fbclid",
    "mibextid",
    "rdid",
    "share_url",
    "ref",
    "refid",
    "_rdc",
    "_rdr",
  ].forEach((key) => u.searchParams.delete(key));

  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (!host.includes("facebook.com") && !host.includes("fb.watch") && !host.includes("fb.com")) {
    return u.toString();
  }

  // Prefer www canonical host
  const path = u.pathname;

  const reel = path.match(/\/reel\/(\d+)/i);
  if (reel) return `https://www.facebook.com/reel/${reel[1]}`;

  const video = path.match(/\/(?:[^/]+\/)?videos\/(\d+)/i);
  if (video) return `https://www.facebook.com/watch/?v=${video[1]}`;

  const watch = u.searchParams.get("v");
  if ((/\/watch\/?/i.test(path) || host.includes("fb.watch")) && watch) {
    return `https://www.facebook.com/watch/?v=${watch}`;
  }

  // Keep posts/pfbid and story URLs path-only
  u.hash = "";
  u.hostname = "www.facebook.com";
  return u.toString().replace(/\/$/, "") || u.toString();
}

function candidateUrls(canonical) {
  const urls = [canonical];
  try {
    const u = new URL(canonical);
    const reel = u.pathname.match(/\/reel\/(\d+)/i)?.[1];
    const watch = u.searchParams.get("v");
    if (reel) {
      urls.push(`https://www.facebook.com/watch/?v=${reel}`);
      urls.push(`https://web.facebook.com/reel/${reel}`);
    }
    if (watch) {
      urls.push(`https://www.facebook.com/reel/${watch}`);
      urls.push(`https://web.facebook.com/watch/?v=${watch}`);
    }
    if (/\/posts\//i.test(u.pathname) || /story_fbid=/i.test(u.search)) {
      urls.push(canonical.replace("www.facebook.com", "web.facebook.com"));
    }
  } catch {
    /* ignore */
  }
  return [...new Set(urls)];
}

async function fetchHtml(url, { cookie = "", referer = "" } = {}) {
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
    "Sec-Ch-Ua": '"Chromium";v="131", "Not_A Brand";v="24"',
    "Sec-Ch-Ua-Mobile": "?0",
    "Sec-Ch-Ua-Platform": '"macOS"',
  };
  if (cookie) headers.Cookie = cookie;
  if (referer) headers.Referer = referer;

  const res = await fetch(url, {
    headers,
    cache: "no-store",
    redirect: "follow",
  });
  return {
    ok: res.ok,
    status: res.status,
    html: await res.text(),
    cookies: collectCookies(res),
    url: res.url,
  };
}

function engagementFromHtml(html) {
  if (!html || html.length < 2000) return null;

  const views = parseCount(
    html.match(/"play_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"play_count_reduced"\s*:\s*"([^"]+)"/)?.[1] ??
      html.match(/"video_view_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/aria-label="[^"]*?([\d,.KMB]+)\s*views?"/i)?.[1]
  );

  const likes = parseCount(
    html.match(/"unified_reactors"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"reaction_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"reaction_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/Like,?\s*([\d,.KMB]+)\s*reactions?/i)?.[1] ??
      html.match(/aria-label="Like,?\s*([\d,.KMB]+)\s*reactions?"/i)?.[1]
  );

  const comments = parseCount(
    html.match(/"total_comment_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"comment_count"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"comment_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/Comment,?\s*([\d,.KMB]+)\s*comments?/i)?.[1] ??
      html.match(/aria-label="Comment,?\s*([\d,.KMB]+)\s*comments?"/i)?.[1]
  );

  const shares = parseCount(
    html.match(/"share_count_reduced"\s*:\s*"([^"]+)"/)?.[1] ??
      html.match(/"share_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/"share_count"\s*:\s*(\d+)/)?.[1] ??
      html.match(/Share,?\s*([\d,.KMB]+)\s*shares?/i)?.[1] ??
      html.match(/aria-label="Share,?\s*([\d,.KMB]+)\s*shares?"/i)?.[1]
  );

  if (views == null && likes == null && comments == null && shares == null) {
    return null;
  }

  const title =
    html
      .match(/<title>([^<]+)<\/title>/i)?.[1]
      ?.replace(/\s*\|\s*Facebook\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140) || null;

  return {
    views,
    likes,
    comments,
    shares,
    reach: null,
    title,
  };
}

/**
 * @returns {{
 *  postUrl: string,
 *  views: number|null,
 *  likes: number|null,
 *  comments: number|null,
 *  shares: number|null,
 *  reach: null,
 *  title: string|null,
 *  source: string,
 * } | null}
 */
export async function fetchFacebookPostStats(rawUrl) {
  const postUrl = normalizeFacebookPostUrl(rawUrl);
  if (!postUrl) return null;

  const home = await fetchHtml("https://www.facebook.com/watch", {
    cookie: envCookies(),
  }).catch(() => null);

  let cookie = mergeCookieHeader(envCookies(), home?.cookies || []);

  let best = null;
  let source = "facebook";

  for (const url of candidateUrls(postUrl)) {
    const page = await fetchHtml(url, {
      cookie,
      referer: "https://www.facebook.com/",
    }).catch(() => null);
    if (!page) continue;
    cookie = mergeCookieHeader(cookie, page.cookies || []);
    const next = engagementFromHtml(page.html);
    if (!next) continue;
    best = {
      views: next.views ?? best?.views ?? null,
      likes: next.likes ?? best?.likes ?? null,
      comments: next.comments ?? best?.comments ?? null,
      shares: next.shares ?? best?.shares ?? null,
      reach: null,
      title: next.title || best?.title || null,
    };
    source = "facebook-html";
    if (best.likes != null || best.views != null) break;
  }

  if (!best) {
    return {
      postUrl,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      reach: null,
      title: null,
      source: "facebook",
    };
  }

  return {
    postUrl,
    ...best,
    source,
  };
}
