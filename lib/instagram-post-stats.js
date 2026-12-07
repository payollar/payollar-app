/**
 * Public Instagram post/reel engagement (views/likes/comments).
 * Same cookie-warming style as profile follower lookups.
 *
 * Optional: set INSTAGRAM_COOKIES (e.g. "sessionid=...; ds_user_id=...; csrftoken=...")
 * for much more reliable play counts when Meta rate-limits signed-out traffic.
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

function envCookies() {
  return String(process.env.INSTAGRAM_COOKIES || "").trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function instagramShortcodeFromUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    const match = u.pathname.match(/\/(?:reel|reels|p|tv)\/([^/?#]+)/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

function shortcodeToMediaId(shortcode) {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let id = 0n;
  for (const char of String(shortcode || "")) {
    const index = alphabet.indexOf(char);
    if (index < 0) return null;
    id = id * 64n + BigInt(index);
  }
  return id.toString();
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

function engagementFromMedia(media) {
  if (!media) return null;
  const views = parseCount(
    media.video_play_count ??
      media.video_view_count ??
      media.play_count ??
      media.ig_play_count ??
      media.view_count
  );
  const likes = parseCount(
    media.edge_media_preview_like?.count ??
      media.edge_liked_by?.count ??
      media.like_count ??
      media.likes
  );
  const comments = parseCount(
    media.edge_media_to_parent_comment?.count ??
      media.edge_media_to_comment?.count ??
      media.comment_count ??
      media.comments
  );

  // Drop nonsense: views lower than likes on a reel
  const safeViews =
    views != null && likes != null && views < likes ? null : views;

  if (safeViews == null && likes == null && comments == null) return null;

  const caption =
    media.edge_media_to_caption?.edges?.[0]?.node?.text ||
    media.caption?.text ||
    media.accessibility_caption ||
    null;

  return {
    views: safeViews,
    likes,
    comments,
    shares: null,
    reach: null,
    title: caption ? String(caption).replace(/\n/g, " ").slice(0, 140) : null,
    owner:
      media.owner?.username ||
      media.user?.username ||
      media.owner?.id ||
      null,
  };
}

function engagementFromHtml(html) {
  if (!html) return null;
  const views = parseCount(
    html.match(/"video_play_count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"play_count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"ig_play_count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"video_view_count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"fb_play_count"\s*:\s*(\d+)/)?.[1]
  );
  const likes = parseCount(
    html.match(/"edge_media_preview_like"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"edge_liked_by"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"likes"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"like_count"\s*:\s*(\d+)/)?.[1] ||
      // Accessibility / UI copy occasionally baked into the payload
      html.match(/aria-label="(\d[\d,]*)\s*likes?"/i)?.[1] ||
      html.match(/>(\d[\d,]*)<\/[^>]*>\s*<[^>]*>\s*likes?/i)?.[1]
  );
  const comments = parseCount(
    html.match(
      /"edge_media_to_parent_comment"\s*:\s*\{\s*"count"\s*:\s*(\d+)/
    )?.[1] ||
      html.match(/"edge_media_to_comment"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/"comment_count"\s*:\s*(\d+)/)?.[1] ||
      html.match(/aria-label="(\d[\d,]*)\s*comments?"/i)?.[1]
  );
  const safeViews =
    views != null && likes != null && views < likes ? null : views;
  if (safeViews == null && likes == null && comments == null) return null;
  return {
    views: safeViews,
    likes,
    comments,
    shares: null,
    reach: null,
    title: null,
    owner: html.match(/"username"\s*:\s*"([^"]+)"/)?.[1] || null,
  };
}

async function graphqlLookup(shortcode, { cookie, csrf, lsd, appId, referer }) {
  const res = await fetch("https://www.instagram.com/api/graphql", {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/x-www-form-urlencoded",
      "X-IG-App-ID": appId,
      "X-CSRFToken": csrf,
      "X-FB-LSD": lsd,
      "X-ASBD-ID": "129477",
      "Sec-Fetch-Site": "same-origin",
      Origin: "https://www.instagram.com",
      Referer: referer,
      Cookie: cookie || `csrftoken=${csrf}`,
      Accept: "*/*",
    },
    body: new URLSearchParams({
      variables: JSON.stringify({
        shortcode,
        fetch_tagged_user_count: null,
        hoisted_comment_id: null,
        hoisted_reply_id: null,
      }),
      doc_id: "10015901848480474",
      lsd,
    }),
    cache: "no-store",
  });

  const json = await res.json().catch(() => null);
  const media =
    json?.data?.xdt_shortcode_media || json?.data?.shortcode_media || null;
  const error =
    json?.errors?.[0]?.message ||
    (json?.require_login ? "require_login" : null) ||
    (!res.ok ? `http_${res.status}` : null);

  return { media, error, status: res.status };
}

async function mediaInfoLookup(mediaId, { cookie, csrf, appId, referer }) {
  const res = await fetch(
    `https://www.instagram.com/api/v1/media/${mediaId}/info/`,
    {
      headers: {
        "User-Agent": UA,
        Accept: "*/*",
        "X-IG-App-ID": appId,
        "X-CSRFToken": csrf,
        "X-ASBD-ID": "129477",
        "X-Requested-With": "XMLHttpRequest",
        Referer: referer,
        Cookie: cookie || `csrftoken=${csrf}`,
      },
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  return json?.items?.[0] || null;
}

/**
 * @returns {{
 *  postUrl: string,
 *  views: number|null,
 *  likes: number|null,
 *  comments: number|null,
 *  shares: null,
 *  reach: null,
 *  title: string|null,
 *  source: string,
 * } | null}
 */
export async function fetchInstagramPostStats(rawUrl) {
  const shortcode = instagramShortcodeFromUrl(rawUrl);
  if (!shortcode) return null;

  const postUrl = /\/p\//i.test(String(rawUrl))
    ? `https://www.instagram.com/p/${shortcode}/`
    : `https://www.instagram.com/reel/${shortcode}/`;

  // 1) Warm cookies the same way follower sync does
  const home = await fetchHtml("https://www.instagram.com/");
  let cookie = mergeCookieHeader(envCookies(), home.cookies);

  const page = await fetchHtml(postUrl, {
    cookie,
    referer: "https://www.instagram.com/",
  });
  cookie = mergeCookieHeader(cookie, page.cookies);

  const csrf =
    cookie.match(/csrftoken=([^;]+)/)?.[1] ||
    page.html.match(/"csrf_token":"([^"]+)"/)?.[1] ||
    "missing";
  const lsd =
    page.html.match(/\["LSD",\[\],\{"token":"([^"]+)"\}/)?.[1] ||
    page.html.match(/"lsd"\s*:\s*"([^"]+)"/)?.[1] ||
    "AVqbxe3J_YA";
  const appId = page.html.match(/"APP_ID":"(\d+)"/)?.[1] || "936619743392459";

  // 2) Embedded JSON on the page (works when Meta still ships counts in HTML)
  let best = engagementFromHtml(page.html);
  let source = best ? "instagram-html" : null;

  // 3) GraphQL — retry once on rate limit
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (best?.views != null && best?.likes != null) break;
    const gql = await graphqlLookup(shortcode, {
      cookie,
      csrf,
      lsd,
      appId,
      referer: postUrl,
    });
    if (gql.media) {
      const next = engagementFromMedia(gql.media);
      if (next) {
        best = {
          views: next.views ?? best?.views ?? null,
          likes: next.likes ?? best?.likes ?? null,
          comments: next.comments ?? best?.comments ?? null,
          shares: null,
          reach: null,
          title: next.title || best?.title || null,
          owner: next.owner || best?.owner || null,
        };
        source = "instagram-graphql";
      }
      break;
    }
    if (/rate limit/i.test(String(gql.error || "")) && attempt === 0) {
      await sleep(1500);
      continue;
    }
    break;
  }

  // 4) Media info endpoint
  if (!best?.views || !best?.likes) {
    const mediaId = shortcodeToMediaId(shortcode);
    if (mediaId) {
      const item = await mediaInfoLookup(mediaId, {
        cookie,
        csrf,
        appId,
        referer: postUrl,
      });
      const next = engagementFromMedia(item);
      if (next) {
        best = {
          views: next.views ?? best?.views ?? null,
          likes: next.likes ?? best?.likes ?? null,
          comments: next.comments ?? best?.comments ?? null,
          shares: null,
          reach: null,
          title: next.title || best?.title || null,
          owner: next.owner || best?.owner || null,
        };
        source = source || "instagram-media-info";
      }
    }
  }

  // 5) Embed page fallback (likes/comments more often than plays)
  if (!best?.likes && !best?.views) {
    const embed = await fetchHtml(`${postUrl.replace(/\/$/, "")}/embed/captioned/`, {
      cookie,
      referer: postUrl,
    });
    const next = engagementFromHtml(embed.html);
    if (next) {
      best = {
        views: next.views ?? best?.views ?? null,
        likes: next.likes ?? best?.likes ?? null,
        comments: next.comments ?? best?.comments ?? null,
        shares: null,
        reach: null,
        title: next.title || best?.title || null,
        owner: next.owner || best?.owner || null,
      };
      source = source || "instagram-embed";
    }
  }

  if (!best) return null;

  return {
    postUrl,
    views: best.views,
    likes: best.likes,
    comments: best.comments,
    shares: null,
    reach: null,
    title: best.title,
    source: source || "instagram",
  };
}
