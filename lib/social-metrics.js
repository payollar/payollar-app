/**
 * Detect platform + extract public engagement from social post URLs.
 *
 * Native / public sources only (no third-party metadata APIs):
 * - YouTube Data API (`YOUTUBE_API_KEY` / `GOOGLE_API_KEY`) + HTML scrape fallback
 * - TikTok via countik video lookup (+ HTML fallback)
 * - Instagram / Facebook / X public HTML or public endpoints (best-effort; IG views often need INSTAGRAM_COOKIES)
 *
 * Reach is usually Insights-only and is left for manual entry.
 */

const PLATFORM_PATTERNS = [
  { id: "instagram", label: "Instagram", test: /(?:instagram\.com|instagr\.am)\//i },
  { id: "tiktok", label: "TikTok", test: /(?:tiktok\.com|vm\.tiktok\.com)\//i },
  { id: "youtube", label: "YouTube", test: /(?:youtube\.com|youtu\.be)\//i },
  { id: "x", label: "X", test: /(?:twitter\.com|x\.com)\//i },
  { id: "facebook", label: "Facebook", test: /(?:facebook\.com|fb\.watch)\//i },
  { id: "linkedin", label: "LinkedIn", test: /linkedin\.com\//i },
];

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

export function detectSocialPlatform(url) {
  if (!url || typeof url !== "string") return null;
  const match = PLATFORM_PATTERNS.find((p) => p.test.test(url.trim()));
  return match ? { id: match.id, label: match.label } : { id: "other", label: "Other" };
}

/** Strip tracking params and canonicalize common social post URLs. */
export function normalizeSocialUrl(raw) {
  let value = String(raw || "").trim();
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let u;
  try {
    u = new URL(value);
  } catch {
    return value;
  }

  // Drop share/tracking junk Instagram / TikTok paste into the clipboard
  [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "igsh",
    "igshid",
    "img_index",
    "psln",
    "srtk",
    "fbclid",
    "si",
    "feature",
    "pp",
  ].forEach((key) => u.searchParams.delete(key));

  const host = u.hostname.replace(/^www\./, "");
  if (host.includes("instagram.com") || host.includes("instagr.am")) {
    const match = u.pathname.match(/\/(reel|reels|p|tv)\/([^/?#]+)/i);
    if (match) {
      const kind = match[1].toLowerCase() === "reels" ? "reel" : match[1].toLowerCase();
      return `https://www.instagram.com/${kind}/${match[2]}/`;
    }
  }
  if (host.includes("tiktok.com")) {
    const match = u.pathname.match(/(@[^/]+\/video\/\d+)/i);
    if (match) return `https://www.tiktok.com/${match[1]}`;
    // Short links (vm/vt) are resolved later in tiktok-post-stats
  }
  if (
    host.includes("facebook.com") ||
    host.includes("fb.watch") ||
    host.includes("fb.com")
  ) {
    try {
      // Lazy require avoided — keep sync normalize light
      const reel = u.pathname.match(/\/reel\/(\d+)/i);
      if (reel) return `https://www.facebook.com/reel/${reel[1]}`;
      const video = u.pathname.match(/\/(?:[^/]+\/)?videos\/(\d+)/i);
      if (video) return `https://www.facebook.com/watch/?v=${video[1]}`;
      const watch = u.searchParams.get("v");
      if (watch && (/\/watch/i.test(u.pathname) || host.includes("fb.watch"))) {
        return `https://www.facebook.com/watch/?v=${watch}`;
      }
    } catch {
      /* keep generic cleanup below */
    }
  }
  if (host.includes("youtube.com") || host.includes("youtu.be")) {
    const id = youtubeVideoId(u.toString());
    if (id) return `https://www.youtube.com/watch?v=${id}`;
  }

  u.hash = "";
  return u.toString();
}

/** Drop obviously wrong scrape noise (e.g. views=2 with likes=14). */
function sanitizeEngagement({ views, likes, comments, shares, platform }) {
  let nextViews = views;
  let nextLikes = likes;
  let nextComments = comments;
  let nextShares = shares;

  // Treat zero views as missing — IG/embed often emit 0 when play count is hidden.
  if (nextViews === 0) nextViews = null;

  // Video platforms almost never have fewer views than likes
  if (
    nextViews != null &&
    nextLikes != null &&
    nextViews < nextLikes &&
    ["instagram", "tiktok", "youtube", "facebook"].includes(platform)
  ) {
    nextViews = null;
  }

  return {
    views: nextViews,
    likes: nextLikes,
    comments: nextComments,
    shares: nextShares,
  };
}

function youtubeVideoId(url) {
  try {
    const u = new URL(url.trim());
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").split("/")[0] || null;
    }
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const shorts = u.pathname.match(/\/(?:shorts|embed|live)\/([^/?#]+)/);
    return shorts?.[1] || null;
  } catch {
    return null;
  }
}

function xStatusId(url) {
  try {
    const u = new URL(url.trim());
    const match = u.pathname.match(/\/status\/(\d+)/);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

function parseCount(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value >= 0 ? Math.round(value) : null;
  }
  const raw = String(value).trim().replace(/,/g, "").toUpperCase();
  const match = raw.match(/^([\d.]+)\s*([KMB])?/);
  if (!match) {
    const digits = raw.replace(/[^\d]/g, "");
    return digits ? Number(digits) : null;
  }
  let n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  const suffix = match[2];
  if (suffix === "K") n *= 1_000;
  if (suffix === "M") n *= 1_000_000;
  if (suffix === "B") n *= 1_000_000_000;
  return Math.round(n);
}

function pickJsonNumber(html, patterns) {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1] != null) {
      const n = parseCount(match[1]);
      if (n != null) return n;
    }
  }
  return null;
}

async function fetchText(url, { accept = "text/html" } = {}) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: accept,
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  return res.text();
}

async function extractYouTube(url, base) {
  const id = youtubeVideoId(url);
  if (!id) return base;

  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  let title = null;
  let views = null;
  let likes = null;
  let comments = null;
  let source = "youtube";

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { cache: "no-store" }
    );
    if (oembedRes.ok) {
      const data = await oembedRes.json();
      title = data.title || null;
    }
  } catch {
    /* ignore */
  }

  // Prefer Data API when a key is configured (views, likes, comments).
  // Shares / reach are not in the public Videos API.
  const apiKey = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY;
  if (apiKey) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${id}&key=${apiKey}`;
      const apiRes = await fetch(apiUrl, { cache: "no-store" });
      if (apiRes.ok) {
        const data = await apiRes.json();
        const item = data.items?.[0];
        if (item) {
          title = item.snippet?.title || title;
          views = parseCount(item.statistics?.viewCount);
          likes = parseCount(item.statistics?.likeCount);
          comments = parseCount(item.statistics?.commentCount);
          return {
            ...base,
            postUrl: watchUrl,
            title,
            views,
            likes,
            comments,
            shares: null,
            reach: null,
            source: "youtube-api",
          };
        }
      }
    } catch {
      /* fall through to HTML scrape */
    }
  }

  try {
    const html = await fetchText(watchUrl);
    views =
      pickJsonNumber(html, [
        /"viewCount"\s*:\s*"(\d+)"/,
        /"viewCount"\s*:\s*\{\s*"simpleText"\s*:\s*"([\d,.\sKMB]+)\s*views?"/i,
        /itemprop="interactionCount"[^>]*content="(\d+)"/,
      ]) ?? views;
    likes =
      pickJsonNumber(html, [
        /"label"\s*:\s*"([\d,.KMB]+)\s*likes?"/i,
        /"likeCount"\s*:\s*"(\d+)"/,
      ]) ?? likes;
    comments =
      pickJsonNumber(html, [
        /"commentCount"\s*:\s*"(\d+)"/,
        /"commentCount"\s*:\s*\{\s*"simpleText"\s*:\s*"([\d,.\sKMB]+)/i,
      ]) ?? comments;
    if (!title) {
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      title = titleMatch?.[1]?.replace(/\s*-\s*YouTube\s*$/i, "").trim() || null;
    }
    source = views != null ? "youtube-scrape" : title ? "oembed" : source;
  } catch {
    /* keep what we have */
  }

  return {
    ...base,
    postUrl: watchUrl,
    title,
    views,
    likes,
    comments,
    shares: null,
    reach: null,
    source,
  };
}

async function extractTikTok(url, base) {
  try {
    const { fetchTikTokPostStats } = await import("@/lib/tiktok-post-stats");
    const stats = await fetchTikTokPostStats(url);
    if (!stats) {
      return { ...base, postUrl: normalizeSocialUrl(url) };
    }
    const engagement = sanitizeEngagement({
      views: stats.views,
      likes: stats.likes,
      comments: stats.comments,
      shares: stats.shares,
      platform: "tiktok",
    });
    return {
      ...base,
      postUrl: stats.postUrl || normalizeSocialUrl(url),
      title: stats.title || null,
      ...engagement,
      reach: null,
      source: stats.source || "tiktok",
    };
  } catch (error) {
    console.warn("TikTok post extract failed:", error?.message || error);
    return { ...base, postUrl: normalizeSocialUrl(url) };
  }
}

async function extractX(url, base) {
  const statusId = xStatusId(url);
  if (!statusId) return base;

  try {
    const res = await fetch(`https://api.fxtwitter.com/status/${statusId}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      const tweet = data.tweet || data;
      return {
        ...base,
        title: tweet.text ? String(tweet.text).slice(0, 140) : null,
        views: parseCount(tweet.views ?? tweet.view_count ?? tweet.viewCount),
        likes: parseCount(tweet.likes ?? tweet.favorite_count ?? tweet.likeCount),
        comments: parseCount(tweet.replies ?? tweet.reply_count ?? tweet.replyCount),
        shares: parseCount(tweet.retweets ?? tweet.retweet_count ?? tweet.retweetCount),
        source: "fxtwitter",
      };
    }
  } catch {
    /* fall through */
  }

  return base;
}

async function extractInstagram(url, base) {
  try {
    const { fetchInstagramPostStats } = await import(
      "@/lib/instagram-post-stats"
    );
    const stats = await fetchInstagramPostStats(url);
    if (!stats) {
      return { ...base, postUrl: normalizeSocialUrl(url) };
    }
    const engagement = sanitizeEngagement({
      views: stats.views,
      likes: stats.likes,
      comments: stats.comments,
      shares: stats.shares,
      platform: "instagram",
    });
    return {
      ...base,
      postUrl: stats.postUrl || normalizeSocialUrl(url),
      title: stats.title || null,
      ...engagement,
      reach: null,
      source: stats.source || "instagram",
    };
  } catch (error) {
    console.warn("Instagram post extract failed:", error?.message || error);
    return { ...base, postUrl: normalizeSocialUrl(url) };
  }
}

async function extractFacebook(url, base) {
  try {
    const { fetchFacebookPostStats } = await import(
      "@/lib/facebook-post-stats"
    );
    const stats = await fetchFacebookPostStats(url);
    if (!stats) {
      return { ...base, postUrl: normalizeSocialUrl(url) };
    }
    const engagement = sanitizeEngagement({
      views: stats.views,
      likes: stats.likes,
      comments: stats.comments,
      shares: stats.shares,
      platform: "facebook",
    });
    return {
      ...base,
      postUrl: stats.postUrl || normalizeSocialUrl(url),
      title: stats.title || null,
      ...engagement,
      reach: null,
      source: stats.source || "facebook",
    };
  } catch (error) {
    console.warn("Facebook post extract failed:", error?.message || error);
    return { ...base, postUrl: normalizeSocialUrl(url) };
  }
}

async function extractPlatformNative(normalized, base, platformId) {
  if (platformId === "youtube") return extractYouTube(normalized, base);
  if (platformId === "tiktok") return extractTikTok(normalized, base);
  if (platformId === "x") return extractX(normalized, base);
  if (platformId === "instagram") return extractInstagram(normalized, base);
  if (platformId === "facebook") return extractFacebook(normalized, base);
  return null;
}

/**
 * Best-effort public metadata + engagement counts when platforms expose them.
 * Uses native APIs / public HTML only — no Supadata or similar providers.
 */
export async function extractSocialPostMeta(url) {
  const trimmed = String(url || "").trim();
  if (!trimmed) {
    throw new Error("Paste a post URL first");
  }
  const normalized = normalizeSocialUrl(trimmed);
  if (!normalized) {
    throw new Error("Paste a post URL first");
  }
  try {
    // eslint-disable-next-line no-new
    new URL(normalized);
  } catch {
    throw new Error("That does not look like a valid URL");
  }

  const platform = detectSocialPlatform(normalized);
  const base = {
    postUrl: normalized,
    platform: platform?.id || "other",
    platformLabel: platform?.label || "Other",
    source: "manual",
    extractedAt: new Date().toISOString(),
    title: null,
    views: null,
    likes: null,
    comments: null,
    shares: null,
    reach: null,
  };

  const viaNative = await extractPlatformNative(
    normalized,
    base,
    platform?.id
  );
  if (viaNative) {
    return {
      ...base,
      ...viaNative,
      extractedAt: base.extractedAt,
    };
  }

  return base;
}

export function isSocialCampaignCategory(category = "", subcategory = "") {
  const hay = `${category} ${subcategory}`.toLowerCase();
  return /social|influencer|video|reel|tiktok|instagram|clip|content|ugc/.test(hay);
}

export function buildChecklistFromDeliverables(deliverables = [], { social = false } = {}) {
  const items = [];
  const seen = new Set();

  const push = (label) => {
    const clean = String(label || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      id: `item_${items.length + 1}`,
      label: clean,
      done: false,
    });
  };

  (Array.isArray(deliverables) ? deliverables : []).forEach(push);

  if (items.length === 0) {
    push("Deliverable completed as briefed");
    push("Creative matches brand guidelines");
  }

  if (social) {
    push("Content posted to the agreed platform(s)");
    push("Brand / campaign tagged correctly");
    push("Required caption, hashtags, or CTA included");
    push("Post link added under proof");
  }

  push("Ready for client review");
  return items;
}
