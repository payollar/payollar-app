/**
 * Public TikTok post engagement (views/likes/comments/shares).
 *
 * Primary: same unofficial countik lookup used for follower sync
 * (`POST /api/video/exist` with `{ url }`). Override with TIKTOK_VIDEO_STATS_URL.
 *
 * Fallback: cookie-warmed HTML scrape of `__UNIVERSAL_DATA_FOR_REHYDRATION__`
 * (TikTok often WAF-blocks this path). Optional TIKTOK_COOKIES can help.
 */

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const UA_MOBILE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

function parseCount(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value >= 0 ? Math.round(value) : null;
  }
  const raw = String(value).trim().replace(/,/g, "").toUpperCase();
  const match = raw.match(/^([\d.]+)\s*([KMB])?/);
  if (!match) {
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  let n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  if (match[2] === "K") n *= 1e3;
  if (match[2] === "M") n *= 1e6;
  if (match[2] === "B") n *= 1e9;
  return Math.round(n);
}

function videoStatsUrl() {
  return String(
    process.env.TIKTOK_VIDEO_STATS_URL ||
      "https://countik.com/api/video/exist"
  )
    .trim()
    .replace(/\/$/, "");
}

function envCookies() {
  return String(process.env.TIKTOK_COOKIES || "").trim();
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

export function tiktokVideoIdFromUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    const match = u.pathname.match(/\/video\/(\d+)/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

export function tiktokHandleFromVideoUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    const match = u.pathname.match(/\/@([^/?#]+)/i);
    return match?.[1] ? `@${match[1]}` : null;
  } catch {
    return null;
  }
}

/** Resolve vm.tiktok.com / shortened links to a canonical @user/video/id URL. */
export async function resolveTikTokPostUrl(rawUrl) {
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

  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const already =
    host.includes("tiktok.com") && /\/@[^/]+\/video\/\d+/i.test(u.pathname);
  if (already) {
    const handle = u.pathname.match(/\/@([^/?#]+)/i)?.[1];
    const id = u.pathname.match(/\/video\/(\d+)/i)?.[1];
    if (handle && id) return `https://www.tiktok.com/@${handle}/video/${id}`;
  }

  // Follow redirects for short links
  if (host.includes("vm.tiktok.com") || host.includes("vt.tiktok.com") || /\/t\//i.test(u.pathname)) {
    try {
      const res = await fetch(u.toString(), {
        method: "GET",
        redirect: "follow",
        cache: "no-store",
        headers: {
          "User-Agent": UA_MOBILE,
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
      const finalUrl = res.url || u.toString();
      const handle = finalUrl.match(/\/@([^/?#]+)/i)?.[1];
      const id = finalUrl.match(/\/video\/(\d+)/i)?.[1];
      if (handle && id) return `https://www.tiktok.com/@${handle}/video/${id}`;
      return finalUrl;
    } catch {
      return u.toString();
    }
  }

  return u.toString();
}

function engagementFromProvider(data, postUrl) {
  if (!data || data.status === "error") return null;
  const views = parseCount(data.plays ?? data.playCount ?? data.views ?? data.viewCount);
  const likes = parseCount(data.likes ?? data.diggCount ?? data.likeCount);
  const comments = parseCount(data.comments ?? data.commentCount);
  const shares = parseCount(data.shares ?? data.shareCount);
  if (views == null && likes == null && comments == null && shares == null) {
    return null;
  }
  const creator = data.creator ? String(data.creator).replace(/^@/, "") : null;
  const id = data.id ? String(data.id) : tiktokVideoIdFromUrl(postUrl);
  const canonical =
    creator && id
      ? `https://www.tiktok.com/@${creator}/video/${id}`
      : postUrl;

  return {
    postUrl: canonical,
    views,
    likes,
    comments,
    shares,
    reach: null,
    title: data.desc ? String(data.desc).replace(/\n/g, " ").slice(0, 140) : null,
    source: "tiktok-countik",
  };
}

async function fetchViaCountik(postUrl) {
  const endpoint = videoStatsUrl();
  const res = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    headers: {
      "User-Agent": UA,
      Accept: "application/json,text/plain,*/*",
      "Content-Type": "application/json",
      Referer: "https://countik.com/",
      Origin: "https://countik.com",
    },
    body: JSON.stringify({ url: postUrl }),
  });

  const raw = await res.text();
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(
      `TikTok video stats returned non-JSON (${res.status}). Provider may be blocked.`
    );
  }

  if (!res.ok) {
    throw new Error(
      (data && (data.message || data.error)) ||
        `TikTok video stats error (${res.status})`
    );
  }

  return engagementFromProvider(data, postUrl);
}

function engagementFromHtml(html, postUrl) {
  if (!html) return null;

  let item = null;
  const universal = html.match(
    /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)<\/script>/is
  );
  if (universal?.[1]) {
    try {
      const data = JSON.parse(universal[1]);
      const scope = data?.__DEFAULT_SCOPE__ || {};
      const detail =
        scope["webapp.video-detail"] ||
        scope["webapp.reflow.video.detail"] ||
        null;
      item =
        detail?.itemInfo?.itemStruct ||
        detail?.itemStruct ||
        detail?.itemInfo ||
        null;
    } catch {
      /* fall through to regex */
    }
  }

  if (!item) {
    const sigi = html.match(
      /<script[^>]+id="SIGI_STATE"[^>]*>(.*?)<\/script>/is
    );
    if (sigi?.[1]) {
      try {
        const data = JSON.parse(sigi[1]);
        const itemModule = data?.ItemModule || data?.itemModule || {};
        const firstKey = Object.keys(itemModule)[0];
        item = firstKey ? itemModule[firstKey] : null;
      } catch {
        /* ignore */
      }
    }
  }

  const stats = item?.stats || item?.statsV2 || {};
  const views = parseCount(
    stats.playCount ??
      stats.play_count ??
      item?.playCount ??
      html.match(/"playCount"\s*:\s*"?(\d+)"?/)?.[1] ??
      html.match(/"viewCount"\s*:\s*"?(\d+)"?/)?.[1]
  );
  const likes = parseCount(
    stats.diggCount ??
      stats.digg_count ??
      item?.diggCount ??
      html.match(/"diggCount"\s*:\s*"?(\d+)"?/)?.[1] ??
      html.match(/"likeCount"\s*:\s*"?(\d+)"?/)?.[1]
  );
  const comments = parseCount(
    stats.commentCount ??
      stats.comment_count ??
      item?.commentCount ??
      html.match(/"commentCount"\s*:\s*"?(\d+)"?/)?.[1]
  );
  const shares = parseCount(
    stats.shareCount ??
      stats.share_count ??
      item?.shareCount ??
      html.match(/"shareCount"\s*:\s*"?(\d+)"?/)?.[1]
  );

  if (views == null && likes == null && comments == null && shares == null) {
    return null;
  }

  const title =
    item?.desc ||
    html.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/\s*\|\s*TikTok\s*$/i, "").trim() ||
    null;

  return {
    postUrl,
    views,
    likes,
    comments,
    shares,
    reach: null,
    title: title ? String(title).replace(/\n/g, " ").slice(0, 140) : null,
    source: "tiktok-html",
  };
}

async function fetchHtml(url, { cookie = "", referer = "", mobile = false } = {}) {
  const headers = {
    "User-Agent": mobile ? UA_MOBILE : UA,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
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

async function fetchViaHtml(postUrl) {
  const home = await fetchHtml("https://www.tiktok.com/", { mobile: true });
  let cookie = mergeCookieHeader(envCookies(), home.cookies);

  const page = await fetchHtml(postUrl, {
    cookie,
    referer: "https://www.tiktok.com/",
    mobile: true,
  });
  cookie = mergeCookieHeader(cookie, page.cookies);

  // Retry once with desktop UA if mobile came back empty / WAF
  let best = engagementFromHtml(page.html, postUrl);
  if (!best) {
    const desk = await fetchHtml(postUrl, {
      cookie,
      referer: "https://www.tiktok.com/",
      mobile: false,
    });
    best = engagementFromHtml(desk.html, postUrl);
  }
  return best;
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
export async function fetchTikTokPostStats(rawUrl) {
  const resolved = await resolveTikTokPostUrl(rawUrl);
  if (!resolved) return null;

  const postUrl = (() => {
    try {
      const u = new URL(resolved);
      const handle = u.pathname.match(/\/@([^/?#]+)/i)?.[1];
      const id = u.pathname.match(/\/video\/(\d+)/i)?.[1];
      if (handle && id) return `https://www.tiktok.com/@${handle}/video/${id}`;
    } catch {
      /* keep resolved */
    }
    return resolved;
  })();

  // 1) countik (same family as follower sync) — usually returns plays/likes/comments/shares
  try {
    const viaProvider = await fetchViaCountik(postUrl);
    if (viaProvider) return viaProvider;
  } catch (error) {
    console.warn(
      "TikTok video provider failed:",
      error?.message || error
    );
  }

  // 2) HTML scrape fallback (often WAF-blocked without cookies)
  try {
    const viaHtml = await fetchViaHtml(postUrl);
    if (viaHtml) return viaHtml;
  } catch (error) {
    console.warn("TikTok HTML scrape failed:", error?.message || error);
  }

  // 3) oEmbed at least gives a title signal when the video exists
  try {
    const oembedRes = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(postUrl)}`,
      { cache: "no-store", headers: { "User-Agent": UA, Accept: "application/json" } }
    );
    if (oembedRes.ok) {
      const data = await oembedRes.json();
      const title = data?.title || data?.author_name || null;
      if (title) {
        return {
          postUrl,
          views: null,
          likes: null,
          comments: null,
          shares: null,
          reach: null,
          title: String(title).slice(0, 140),
          source: "tiktok-oembed",
        };
      }
    }
  } catch {
    /* ignore */
  }

  return {
    postUrl,
    views: null,
    likes: null,
    comments: null,
    shares: null,
    reach: null,
    title: null,
    source: "tiktok",
  };
}
