/**
 * Rate card section "kinds" — spot flights vs flat / length / package products.
 * Stations publish only what they sell; kinds change columns + buyer copy.
 */

export const SECTION_KINDS = {
  spot: {
    id: "spot",
    label: "Spot rates",
    shortLabel: "Spot",
    description:
      "Daypart × Mon–Fri / Sat–Sun × spot length (60 / 45 / 30 / 15s). TVC, LPM, jingles…",
    bucket: "spot",
  },
  flat: {
    id: "flat",
    label: "Flat / fixed rate",
    shortLabel: "Flat",
    description:
      "One price per variant — news coverage, funeral announcement, logo display…",
    bucket: "other",
  },
  length: {
    id: "length",
    label: "Length-based",
    shortLabel: "Length",
    description:
      "Priced by duration bands (5 / 10 / 15 / 30 mins) — documentaries, long-form…",
    bucket: "other",
  },
  package: {
    id: "package",
    label: "Package",
    shortLabel: "Package",
    description:
      "Named packages with a single price — monthly promo, airtime sale, preaching belt…",
    bucket: "other",
  },
};

export const SECTION_KIND_IDS = Object.keys(SECTION_KINDS);

export function normalizeSectionKind(value) {
  const key = String(value || "")
    .trim()
    .toLowerCase();
  if (SECTION_KINDS[key]) return key;
  return "spot";
}

export function sectionKindMeta(kind) {
  return SECTION_KINDS[normalizeSectionKind(kind)] || SECTION_KINDS.spot;
}

/** Infer kind from table columns when section.kind is missing. */
export function inferSectionKindFromTable(table) {
  const columns = table?.columns || [];
  if (!columns.length) return "spot";

  const roles = columns
    .map((c) =>
      c?.config && typeof c.config === "object" ? c.config.role : null
    )
    .filter(Boolean);
  const names = columns.map((c) => String(c.name || "").toLowerCase());

  const hasSpotDurations = roles.some((r) => /^rate_(15|30|45|60)s$/i.test(r));
  const hasLengthMins = names.some((n) => /\d+\s*min/.test(n));
  const currencyCols = columns.filter((c) => c.dataType === "CURRENCY");
  const hasPackageRole = roles.includes("rate_package") || names.includes("package rate");
  const hasFlatRate =
    roles.includes("rate_flat") ||
    names.some((n) => n === "rate" || n === "price");

  if (hasLengthMins && !hasSpotDurations) return "length";
  if (hasPackageRole) return "package";
  if (hasFlatRate && currencyCols.length <= 2 && !hasSpotDurations) return "flat";
  if (hasSpotDurations) return "spot";
  if (currencyCols.length === 1) return "flat";
  return "spot";
}

export function resolveSectionKind(section) {
  if (section?.kind) return normalizeSectionKind(section.kind);
  const table = section?.tables?.[0];
  if (table) return inferSectionKindFromTable(table);
  return "spot";
}
