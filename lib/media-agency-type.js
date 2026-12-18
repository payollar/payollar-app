/**
 * Agency vertical (TV / Radio / …) — drives signup + dashboard scoping.
 *
 * Media admin accounts (e.g. media@payollar.com) are unrestricted and can
 * create / manage every listing type for QA and platform ops.
 *
 * Agencies may select one or more mediaTypes at register time.
 * primaryMediaType remains the first selected type for legacy callers.
 */

/** Default admin emails; extend via MEDIA_AGENCY_ADMIN_EMAILS (comma-separated). */
const DEFAULT_MEDIA_AGENCY_ADMIN_EMAILS = ["media@payollar.com"];

export function getMediaAgencyAdminEmails() {
  const fromEnv = String(process.env.MEDIA_AGENCY_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_MEDIA_AGENCY_ADMIN_EMAILS, ...fromEnv]);
}

export function isMediaAgencyAdminEmail(email) {
  if (!email) return false;
  return getMediaAgencyAdminEmails().has(String(email).trim().toLowerCase());
}

/**
 * Effective single vertical for UI/API scoping.
 * Admins → null (all types). Multi-type agencies → null (use resolveAgencyMediaTypes).
 * Single-type → that type.
 */
export function effectiveAgencyMediaType({
  email,
  agencyEmail,
  primaryMediaType,
  mediaTypes,
  isMediaAdmin,
} = {}) {
  if (
    isMediaAdmin === true ||
    isMediaAgencyAdminEmail(email) ||
    isMediaAgencyAdminEmail(agencyEmail)
  ) {
    return null;
  }
  const types = resolveAgencyMediaTypes({
    primaryMediaType,
    mediaTypes,
    isMediaAdmin: false,
  });
  if (types.length !== 1) return null;
  return types[0];
}

export const MEDIA_AGENCY_TYPES = [
  {
    value: "TV",
    label: "TV",
    description: "Broadcast & TV stations",
    agencyPlaceholder: "e.g. TV3, Joy Prime",
    listingNoun: "station",
  },
  {
    value: "RADIO",
    label: "Radio",
    description: "FM / radio stations",
    agencyPlaceholder: "e.g. Joy FM, Peace FM",
    listingNoun: "station",
  },
  {
    value: "BILLBOARD",
    label: "Billboard",
    description: "OOH & outdoor sites",
    agencyPlaceholder: "e.g. Accra OOH Network",
    listingNoun: "site",
  },
  {
    value: "DIGITAL",
    label: "Digital",
    description: "Web, apps & digital inventory",
    agencyPlaceholder: "e.g. MyNews Online",
    listingNoun: "property",
  },
  {
    value: "INFLUENCER_MARKETING",
    label: "Influencer",
    description: "Creator / influencer campaigns",
    agencyPlaceholder: "e.g. Creator House GH",
    listingNoun: "channel",
  },
  {
    value: "VIDEO_CLIPPING",
    label: "Video clipping",
    description: "Clip & highlight packages",
    agencyPlaceholder: "e.g. ClipDesk Africa",
    listingNoun: "package line",
  },
];

export function mediaAgencyTypeMeta(value) {
  const normalized = normalizeMediaAgencyType(value);
  return MEDIA_AGENCY_TYPES.find((t) => t.value === normalized) || null;
}

export const MEDIA_AGENCY_TYPE_VALUES = MEDIA_AGENCY_TYPES.map((t) => t.value);

export const MEDIA_TYPE_STORAGE_KEY = "payollar_media_primary_type";

export function isValidMediaAgencyType(value) {
  return MEDIA_AGENCY_TYPE_VALUES.includes(String(value || "").toUpperCase());
}

export function normalizeMediaAgencyType(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (!isValidMediaAgencyType(raw)) return null;
  return raw;
}

/** Dedupe + normalize a list of media types (order preserved). */
export function normalizeMediaAgencyTypes(value) {
  const list = Array.isArray(value)
    ? value
    : value == null || value === ""
      ? []
      : [value];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const normalized = normalizeMediaAgencyType(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/**
 * Resolve the agency's allowed verticals.
 * Admins → all types. Otherwise mediaTypes, else [primaryMediaType], else [].
 */
export function resolveAgencyMediaTypes({
  email,
  agencyEmail,
  primaryMediaType,
  mediaTypes,
  isMediaAdmin,
} = {}) {
  if (
    isMediaAdmin === true ||
    isMediaAgencyAdminEmail(email) ||
    isMediaAgencyAdminEmail(agencyEmail)
  ) {
    return [...MEDIA_AGENCY_TYPE_VALUES];
  }
  const fromArray = normalizeMediaAgencyTypes(mediaTypes);
  if (fromArray.length) return fromArray;
  const primary = normalizeMediaAgencyType(primaryMediaType);
  return primary ? [primary] : [];
}

/** First type from a multi-select payload (legacy primaryMediaType). */
export function primaryFromMediaTypes(mediaTypes, fallback = null) {
  const types = normalizeMediaAgencyTypes(mediaTypes);
  if (types.length) return types[0];
  return normalizeMediaAgencyType(fallback);
}

export function mediaAgencyTypeLabel(value) {
  const normalized = normalizeMediaAgencyType(value);
  return (
    MEDIA_AGENCY_TYPES.find((t) => t.value === normalized)?.label ||
    normalized ||
    "Media"
  );
}

export function mediaAgencyTypesLabel(types) {
  const normalized = normalizeMediaAgencyTypes(types);
  if (!normalized.length) return "Media";
  return normalized.map((t) => mediaAgencyTypeLabel(t)).join(" · ");
}

/**
 * Listing types this agency is allowed to create.
 * Pass `{ email }` / `{ isMediaAdmin: true }` for unrestricted admins.
 * Pass `{ mediaTypes }` when the agency selected multiple verticals.
 */
export function allowedListingTypesForAgency(primaryMediaType, options = {}) {
  const types = resolveAgencyMediaTypes({
    primaryMediaType,
    mediaTypes: options.mediaTypes,
    email: options.email,
    agencyEmail: options.agencyEmail,
    isMediaAdmin: options.isMediaAdmin,
  });
  if (!types.length) return MEDIA_AGENCY_TYPE_VALUES;
  return types;
}

export function agencyAllowsListingType(
  primaryMediaType,
  listingType,
  options = {}
) {
  const allowed = allowedListingTypesForAgency(primaryMediaType, options);
  const type = String(listingType || "").toUpperCase();
  return allowed.includes(type);
}

/** Digital / billboard sell fixed packages on Custom packages. */
export function agencyUsesFixedPackages(primaryMediaType) {
  const type = normalizeMediaAgencyType(primaryMediaType);
  return type === "DIGITAL" || type === "BILLBOARD";
}

/**
 * Custom packages nav / workspace.
 * True when any selected vertical is billboard/digital; admins always.
 */
export function agencyUsesCustomPackages(primaryMediaType, options = {}) {
  if (options.isMediaAdmin) return true;
  const types = resolveAgencyMediaTypes({
    primaryMediaType,
    mediaTypes: options.mediaTypes,
    email: options.email,
    agencyEmail: options.agencyEmail,
    isMediaAdmin: options.isMediaAdmin,
  });
  if (!types.length) return false;
  return types.some((t) => agencyUsesFixedPackages(t));
}

/**
 * TV / radio use Smart rate card.
 * True when any selected vertical is TV/radio; admins always; unset → true.
 */
export function agencyUsesSmartRateCard(primaryMediaType, options = {}) {
  if (options.isMediaAdmin) return true;
  const types = resolveAgencyMediaTypes({
    primaryMediaType,
    mediaTypes: options.mediaTypes,
    email: options.email,
    agencyEmail: options.agencyEmail,
    isMediaAdmin: options.isMediaAdmin,
  });
  if (!types.length) return true;
  return types.some((t) => t === "TV" || t === "RADIO");
}

export function readStoredMediaAgencyTypes() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(MEDIA_TYPE_STORAGE_KEY);
    if (!raw) return [];
    if (raw.startsWith("[")) {
      return normalizeMediaAgencyTypes(JSON.parse(raw));
    }
    const single = normalizeMediaAgencyType(raw);
    return single ? [single] : [];
  } catch {
    return [];
  }
}

/** @deprecated Prefer readStoredMediaAgencyTypes — returns first stored type. */
export function readStoredMediaAgencyType() {
  return readStoredMediaAgencyTypes()[0] || null;
}

export function storeMediaAgencyTypes(values) {
  if (typeof window === "undefined") return;
  const types = normalizeMediaAgencyTypes(values);
  try {
    if (types.length) {
      window.sessionStorage.setItem(
        MEDIA_TYPE_STORAGE_KEY,
        JSON.stringify(types)
      );
    } else {
      window.sessionStorage.removeItem(MEDIA_TYPE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

/** @deprecated Prefer storeMediaAgencyTypes */
export function storeMediaAgencyType(value) {
  const normalized = normalizeMediaAgencyType(value);
  storeMediaAgencyTypes(normalized ? [normalized] : []);
}

export function clearStoredMediaAgencyType() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(MEDIA_TYPE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
