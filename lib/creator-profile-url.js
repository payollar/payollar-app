/**
 * Public profile links: payollar.com/{username}
 * Used by creators and media houses (shared handle namespace).
 * Client-safe (no database imports). Server uniqueness lives in username actions.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_]*$/;

/**
 * Top-level paths already used by the app (pages, route groups, public folders).
 * A username must not match any of these, or it would shadow a real page.
 * Keep in sync when adding new top-level routes.
 */
export const RESERVED_USERNAMES = new Set([
  // app/ root
  "academy", "api", "clip", "privacy", "terms", "fonts", "icons", "images",
  // (main) group
  "admin", "appointments", "campaigns", "chat", "client", "contact-support",
  "creator", "help", "media", "media-agencies", "media-agency", "messages",
  "onboarding", "pricing", "products", "rate-cards", "services", "store",
  "talents", "video-call", "events", "brands", "affiliate",
  // (auth) group
  "forgot-password", "reset-password", "sign-in", "sign-up", "verify-email",
  // talents sub-routes
  "all", "leaderboard",
  // framework / common words
  "_next", "favicon", "robots", "sitemap", "mcp", "well-known",
  "login", "logout", "signin", "signup", "register", "settings", "dashboard",
  "profile", "search", "support", "about", "contact", "payollar", "www",
  "null", "undefined", "new", "edit", "root", "system",
]);

/**
 * Validate and normalise a public handle (creator or media house).
 * Returns { ok: true, value } or { ok: false, error }.
 */
export function validatePublicUsername(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (!value) return { ok: false, error: "Choose a username" };
  if (value.length < USERNAME_MIN_LENGTH) {
    return { ok: false, error: `Use at least ${USERNAME_MIN_LENGTH} characters` };
  }
  if (value.length > USERNAME_MAX_LENGTH) {
    return { ok: false, error: `Use ${USERNAME_MAX_LENGTH} characters or fewer` };
  }
  if (!USERNAME_PATTERN.test(value)) {
    return {
      ok: false,
      error: "Use letters, numbers and underscores only (no spaces)",
    };
  }
  if (RESERVED_USERNAMES.has(value)) {
    return { ok: false, error: "That name is reserved. Try another one" };
  }
  return { ok: true, value };
}

/** @deprecated Prefer validatePublicUsername — same rules for creators & media. */
export const validateCreatorUsername = validatePublicUsername;

/**
 * Starting username from a display name, e.g. "Dee Mensah" -> "deemensah".
 * Falls back to `fallback` + letters when the name is too short.
 */
export function usernameBaseFromName(name, fallback = "creator") {
  const base = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
  const prefix = String(fallback || "creator")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 12) || "user";
  return base.length >= USERNAME_MIN_LENGTH
    ? base
    : `${prefix}${base}`.slice(0, 24);
}

/** Path for a creator's public profile. Falls back to the legacy URL until a username exists. */
export function creatorProfilePath(creator) {
  if (creator?.username) return `/${creator.username}`;
  const specialty = encodeURIComponent(String(creator?.specialty || "all").trim() || "all");
  return `/talents/${specialty}/${creator?.id || ""}`;
}

/** Path for a media house public profile. Falls back to /media-agencies/{id}. */
export function mediaAgencyProfilePath(agency) {
  if (agency?.username) return `/${agency.username}`;
  if (agency?.id) return `/media-agencies/${agency.id}`;
  return "/media";
}

/** Full public URL (for copy/share). Pass the site origin, e.g. window.location.origin. */
export function creatorProfileUrl(origin, creator) {
  return `${origin}${creatorProfilePath(creator)}`;
}

export function mediaAgencyProfileUrl(origin, agency) {
  return `${origin}${mediaAgencyProfilePath(agency)}`;
}

/**
 * True when a pathname is a payollar.com/{username} public profile:
 * exactly one segment, matching the username pattern and not reserved.
 * Layouts use this to give those pages the same shell as /talents.
 */
export function isCreatorHandlePath(pathname) {
  const segment = String(pathname || "").replace(/^\//, "").replace(/\/$/, "");
  return (
    Boolean(segment) &&
    !segment.includes("/") &&
    /^[a-z0-9][a-z0-9_]*$/.test(segment) &&
    !RESERVED_USERNAMES.has(segment)
  );
}

export const isPublicHandlePath = isCreatorHandlePath;
