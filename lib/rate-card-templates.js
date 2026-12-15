// Shared Smart Rate Card table templates for media agencies.
// These define common structures so the frontend can provide
// richer, role-based interactions (e.g. time class filters).

import { defaultTimeRangeForSegment } from "@/lib/rate-card-time-range";
import { currencyConfigPatch } from "@/lib/smart-table-currency";

/** Starter segment only — agencies rename / add their own (Morning, Drive, etc.). */
const TIME_CLASS_OPTIONS = ["Prime"];
const DAY_BAND_OPTIONS = ["Mon–Fri", "Sat–Sun"];
const STARTER_SEGMENT = "Prime";
const DEFAULT_CURRENCY = currencyConfigPatch("GHS");

const TIME_RANGE_COLUMN = {
  name: "Time range",
  dataType: "TEXT",
  isVisibleOnFrontend: true,
  isRequiredForBooking: false,
  config: {
    role: "time_range",
    placeholder: "e.g. 6:00pm – 10:00pm",
  },
};

const TIME_CLASS_COLUMN = {
  name: "Time Class / Segment",
  dataType: "DROPDOWN",
  isVisibleOnFrontend: true,
  isRequiredForBooking: true,
  config: {
    role: "time_class",
    options: TIME_CLASS_OPTIONS,
    placeholder: "e.g. Prime",
  },
};

/**
 * One rate sheet per ad type: time class × day band × spot duration.
 * Planner reads 30s by default; day band follows buyer Mon–Fri / Sat–Sun days.
 * Seeds one example segment (Prime) × day bands — add more rows as needed.
 */
function buildAdTypeTimeClassTemplate(adTypeId, adTypeLabel) {
  return {
    key: `ad_type_${adTypeId.replace(/-/g, "_")}_time_class`,
    label: `${adTypeLabel} rates`,
    description: `One rate sheet for ${adTypeLabel}: start with Prime, then add your own segments × Mon–Fri / Sat–Sun × spot length (60/45/30/15s).`,
    defaultTitle: "Rates",
    sectionKind: "spot",
    columns: [
      {
        name: "Ad Type",
        dataType: "TEXT",
        isVisibleOnFrontend: false,
        isRequiredForBooking: true,
        config: { role: "ad_type_identifier" },
      },
      TIME_CLASS_COLUMN,
      TIME_RANGE_COLUMN,
      {
        name: "Days",
        dataType: "DROPDOWN",
        isVisibleOnFrontend: true,
        isRequiredForBooking: true,
        config: {
          role: "day_band",
          options: DAY_BAND_OPTIONS,
        },
      },
      {
        name: "60 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_60s", ...DEFAULT_CURRENCY },
      },
      {
        name: "45 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_45s", ...DEFAULT_CURRENCY },
      },
      {
        name: "30 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_30s", ...DEFAULT_CURRENCY },
      },
      {
        name: "15 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_15s", ...DEFAULT_CURRENCY },
      },
      {
        name: "Impressions",
        dataType: "NUMBER",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "impressions" },
      },
      {
        name: "Programs",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "programs",
          placeholder:
            "e.g. Morning Show, News @ 7 (one per line or comma-separated)",
        },
      },
    ],
    rows: DAY_BAND_OPTIONS.map((band) => ({
      "Ad Type": adTypeId,
      "Time Class / Segment": STARTER_SEGMENT,
      "Time range": defaultTimeRangeForSegment(STARTER_SEGMENT),
      Days: band,
      "60 secs": "",
      "45 secs": "",
      "30 secs": "",
      "15 secs": "",
      Impressions: "",
      Programs: "",
    })),
  };
}

function buildAdTypeTimeClassTemplates() {
  const allAdTypes = [
    { id: "tvc", label: "TVC" },
    { id: "lpm", label: "LPM" },
    { id: "sponsorship", label: "Sponsorship" },
    { id: "product-placement", label: "Product Placement" },
    { id: "documentary", label: "Documentary" },
    { id: "announcement", label: "Announcement" },
    { id: "interview", label: "Interview" },
    { id: "billboard", label: "Billboard" },
    { id: "jingle", label: "Jingle" },
    { id: "produced-spot", label: "Produced Spot" },
    { id: "live-read", label: "Live Read" },
    { id: "custom", label: "Custom" },
  ];
  const seen = new Set();
  return allAdTypes
    .filter((a) => {
      if (seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    })
    .map((a) => buildAdTypeTimeClassTemplate(a.id, a.label));
}

/** Flat / fixed rate — one price per variant (news, funeral, logo…). */
function buildFlatRateTemplate(adTypeId, adTypeLabel) {
  return {
    key: `ad_type_${adTypeId.replace(/-/g, "_")}_flat`,
    label: `${adTypeLabel} flat rates`,
    description: `Fixed prices for ${adTypeLabel}. Rename the segment to Accra / Outside, Promo / Funeral, etc.`,
    defaultTitle: "Rates",
    sectionKind: "flat",
    columns: [
      {
        name: "Ad Type",
        dataType: "TEXT",
        isVisibleOnFrontend: false,
        isRequiredForBooking: true,
        config: { role: "ad_type_identifier" },
      },
      {
        name: "Variant / Segment",
        dataType: "DROPDOWN",
        isVisibleOnFrontend: true,
        isRequiredForBooking: true,
        config: {
          role: "time_class",
          options: ["Standard"],
          placeholder: "e.g. Within Accra, Funeral",
        },
      },
      TIME_RANGE_COLUMN,
      {
        name: "Days",
        dataType: "DROPDOWN",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "day_band", options: DAY_BAND_OPTIONS },
      },
      {
        name: "Rate",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: true,
        config: { role: "rate_flat", ...DEFAULT_CURRENCY },
      },
      {
        name: "Notes",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "notes", placeholder: "e.g. per announcement, commercial only" },
      },
    ],
    rows: [
      {
        "Ad Type": adTypeId,
        "Variant / Segment": "Standard",
        "Time range": "",
        Days: "Mon–Fri",
        Rate: "",
        Notes: "",
      },
    ],
  };
}

/** Length-based — documentary-style duration bands. */
function buildLengthRateTemplate(adTypeId, adTypeLabel) {
  return {
    key: `ad_type_${adTypeId.replace(/-/g, "_")}_length`,
    label: `${adTypeLabel} length rates`,
    description: `Duration bands for ${adTypeLabel}. Use segment for M1–M4 or Commercial/Social; fill minute columns.`,
    defaultTitle: "Rates",
    sectionKind: "length",
    columns: [
      {
        name: "Ad Type",
        dataType: "TEXT",
        isVisibleOnFrontend: false,
        isRequiredForBooking: true,
        config: { role: "ad_type_identifier" },
      },
      TIME_CLASS_COLUMN,
      TIME_RANGE_COLUMN,
      {
        name: "Days",
        dataType: "DROPDOWN",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "day_band", options: DAY_BAND_OPTIONS },
      },
      {
        name: "5 mins",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_300s", ...DEFAULT_CURRENCY },
      },
      {
        name: "10 mins",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_600s", ...DEFAULT_CURRENCY },
      },
      {
        name: "15 mins",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_900s", ...DEFAULT_CURRENCY },
      },
      {
        name: "30 mins",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_1800s", ...DEFAULT_CURRENCY },
      },
      {
        name: "Notes",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "notes", placeholder: "e.g. Commercial vs Social" },
      },
    ],
    rows: DAY_BAND_OPTIONS.map((band) => ({
      "Ad Type": adTypeId,
      "Time Class / Segment": STARTER_SEGMENT,
      "Time range": defaultTimeRangeForSegment(STARTER_SEGMENT),
      Days: band,
      "5 mins": "",
      "10 mins": "",
      "15 mins": "",
      "30 mins": "",
      Notes: "",
    })),
  };
}

/** Package — named buy with a single price. */
function buildPackageRateTemplate(adTypeId, adTypeLabel) {
  return {
    key: `ad_type_${adTypeId.replace(/-/g, "_")}_package`,
    label: `${adTypeLabel} packages`,
    description: `Named packages for ${adTypeLabel}. One price per package row.`,
    defaultTitle: "Packages",
    sectionKind: "package",
    columns: [
      {
        name: "Ad Type",
        dataType: "TEXT",
        isVisibleOnFrontend: false,
        isRequiredForBooking: true,
        config: { role: "ad_type_identifier" },
      },
      {
        name: "Package",
        dataType: "DROPDOWN",
        isVisibleOnFrontend: true,
        isRequiredForBooking: true,
        config: {
          role: "time_class",
          options: ["Standard package"],
          placeholder: "e.g. Music video · 1 month",
        },
      },
      {
        name: "Package rate",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: true,
        config: { role: "rate_package", ...DEFAULT_CURRENCY },
      },
      {
        name: "Notes",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "notes",
          placeholder: "e.g. once a day for 1 month",
        },
      },
    ],
    rows: [
      {
        "Ad Type": adTypeId,
        Package: "Standard package",
        "Package rate": "",
        Notes: "",
      },
    ],
  };
}

function buildKindTemplatesForAdTypes() {
  const customs = [
    { id: "custom", label: "Custom" },
    { id: "documentary", label: "Documentary" },
    { id: "announcement", label: "Announcement" },
    { id: "interview", label: "Interview" },
  ];
  const out = [];
  for (const a of customs) {
    out.push(buildFlatRateTemplate(a.id, a.label));
    out.push(buildLengthRateTemplate(a.id, a.label));
    out.push(buildPackageRateTemplate(a.id, a.label));
  }
  // Generic custom keys used when agency picks kind without a standard id
  out.push(buildFlatRateTemplate("custom", "Custom"));
  out.push(buildLengthRateTemplate("custom", "Custom"));
  out.push(buildPackageRateTemplate("custom", "Custom"));
  // Dedupe by key
  const seen = new Set();
  return out.filter((t) => {
    if (seen.has(t.key)) return false;
    seen.add(t.key);
    return true;
  });
}

export const SMART_RATE_CARD_TEMPLATES = [
  {
    key: "tv_time_classes",
    label: "TV Time Classes & Segments",
    description:
      "Start with one segment (Prime), then add Morning, Drive, Late Night — whatever you sell.",
    defaultTitle: "Time Classes & Segments",
    // Column definitions map directly to SmartTableColumn fields.
    columns: [
      TIME_CLASS_COLUMN,
      TIME_RANGE_COLUMN,
      {
        name: "Mon–Fri Rate (30s)",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "rate_mon_fri_30",
          ...DEFAULT_CURRENCY,
        },
      },
      {
        name: "Sat–Sun Rate (30s)",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "rate_weekend_30",
          ...DEFAULT_CURRENCY,
        },
      },
      {
        name: "Impressions",
        dataType: "NUMBER",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "impressions",
        },
      },
      {
        name: "Programs",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "programs",
          placeholder:
            "e.g. Morning Show, News @ 7 (one per line or comma-separated)",
        },
      },
      {
        name: "Notes",
        dataType: "NOTES",
        isVisibleOnFrontend: false,
        isRequiredForBooking: false,
        config: {
          role: "notes",
        },
      },
    ],
    // One starter row — agencies add their own segments.
    rows: [
      {
        "Time Class / Segment": STARTER_SEGMENT,
        "Time range": defaultTimeRangeForSegment(STARTER_SEGMENT),
        Impressions: "",
        Programs: "",
      },
    ],
  },
  {
    key: "spot_advert",
    label: "Spot Advert",
    description:
      "Start with Prime, then add segments with duration-based pricing (60s, 45s, 30s, 15s).",
    defaultTitle: "Spot Advert Rates",
    columns: [
      TIME_CLASS_COLUMN,
      TIME_RANGE_COLUMN,
      {
        name: "60 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_60s", ...DEFAULT_CURRENCY },
      },
      {
        name: "45 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_45s", ...DEFAULT_CURRENCY },
      },
      {
        name: "30 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_30s", ...DEFAULT_CURRENCY },
      },
      {
        name: "15 secs",
        dataType: "CURRENCY",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "rate_15s", ...DEFAULT_CURRENCY },
      },
      {
        name: "Impressions",
        dataType: "NUMBER",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: { role: "impressions" },
      },
      {
        name: "Programs",
        dataType: "NOTES",
        isVisibleOnFrontend: true,
        isRequiredForBooking: false,
        config: {
          role: "programs",
          placeholder:
            "e.g. Morning Show, News @ 7 (one per line or comma-separated)",
        },
      },
    ],
    rows: [
      {
        "Time Class / Segment": STARTER_SEGMENT,
        "Time range": defaultTimeRangeForSegment(STARTER_SEGMENT),
        "60 secs": "",
        "45 secs": "",
        "30 secs": "",
        "15 secs": "",
        Impressions: "",
        Programs: "",
      },
    ],
  },
  // Per-ad-type: one sheet (time class × Mon–Fri/Sat–Sun × 60/45/30/15s)
  ...buildAdTypeTimeClassTemplates(),
  // Flat / length / package variants for customs + docs / news-style products
  ...buildKindTemplatesForAdTypes(),
];

export function getSmartRateCardTemplate(templateKey) {
  return SMART_RATE_CARD_TEMPLATES.find((t) => t.key === templateKey) || null;
}

/** Get template key for an ad type's time-class rates section */
export function getAdTypeTimeClassTemplateKey(adTypeId) {
  return `ad_type_${String(adTypeId).replace(/-/g, "_")}_time_class`;
}

/**
 * Template key for a section kind.
 * @param {string} adTypeId
 * @param {"spot"|"flat"|"length"|"package"} kind
 */
export function getAdTypeTemplateKeyForKind(adTypeId, kind = "spot") {
  const id = String(adTypeId || "custom").replace(/-/g, "_");
  const k = String(kind || "spot").toLowerCase();
  if (k === "flat") return `ad_type_${id}_flat`;
  if (k === "length") return `ad_type_${id}_length`;
  if (k === "package") return `ad_type_${id}_package`;
  return `ad_type_${id}_time_class`;
}

/** Ad types that have time-class templates, by media type */
export const TV_AD_TYPE_IDS = [
  "tvc",
  "lpm",
  "sponsorship",
  "product-placement",
  "documentary",
  "jingle",
  "announcement",
  "interview",
  "billboard",
];
export const RADIO_AD_TYPE_IDS = [
  "jingle",
  "produced-spot",
  "live-read",
  "lpm",
  "sponsorship",
];
