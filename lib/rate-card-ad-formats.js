/**
 * Derive bookable ad formats from a published rate card's sections / Ad Type cells.
 * Media buying uses this instead of the global TV/radio catalog alone.
 */

import { RADIO_AD_TYPES, TV_AD_TYPES } from "@/lib/ad-types";
import { resolveSectionKind } from "@/lib/rate-card-section-kinds";

const CUSTOM_PREFIX = "custom:";

function getColumnRole(column) {
  if (!column?.config || typeof column.config !== "object") return null;
  return column.config.role ?? null;
}

function findAdTypeColumn(table) {
  const columns = table?.columns || [];
  const byRole = columns.find((c) => getColumnRole(c) === "ad_type_identifier");
  if (byRole) return byRole;
  return (
    columns.find(
      (c) =>
        (c.dataType === "DROPDOWN" || c.dataType === "TEXT") &&
        /ad\s*type|format|spot\s*type|package|ad\s*format/i.test(c.name || "")
    ) || null
  );
}

function norm(v) {
  return (v && String(v).trim().toLowerCase()) || "";
}

function normKey(v) {
  return norm(v).replace(/[\s/_-]+/g, "");
}

export function slugifyAdFormat(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function customAdFormatId(label) {
  const slug = slugifyAdFormat(label);
  return slug ? `${CUSTOM_PREFIX}${slug}` : null;
}

export function isCustomAdFormatId(id) {
  return String(id || "").startsWith(CUSTOM_PREFIX);
}

export function customAdFormatLabelFromId(id) {
  if (!isCustomAdFormatId(id)) return "";
  return String(id)
    .slice(CUSTOM_PREFIX.length)
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function catalogForMediaType(mediaType) {
  const normalized = String(mediaType || "").toLowerCase();
  if (normalized === "radio") return RADIO_AD_TYPES;
  return TV_AD_TYPES;
}

/** Resolve a free-text label to a standard ad type, or null. */
export function resolveStandardAdType(label, mediaType = "tv") {
  const key = normKey(label);
  if (!key) return null;
  const catalog = catalogForMediaType(mediaType);
  return (
    catalog.find((t) => {
      return (
        normKey(t.id) === key ||
        normKey(t.label) === key ||
        normKey(t.fullName) === key
      );
    }) || null
  );
}

/**
 * Match keys for a selected format id (standard or custom:slug).
 * Used by airtime slot filtering.
 */
export function adFormatMatchKeys(selectedAdFormatId, mediaType = "tv") {
  const id = String(selectedAdFormatId || "").trim();
  if (!id) return [];

  const keys = new Set();
  keys.add(norm(id));
  keys.add(normKey(id));

  if (isCustomAdFormatId(id)) {
    const slug = id.slice(CUSTOM_PREFIX.length);
    const label = customAdFormatLabelFromId(id);
    keys.add(norm(slug));
    keys.add(normKey(slug));
    keys.add(norm(label));
    keys.add(normKey(label));
    return [...keys].filter(Boolean);
  }

  const standard = resolveStandardAdType(id, mediaType);
  if (standard) {
    keys.add(norm(standard.id));
    keys.add(norm(standard.label));
    keys.add(norm(standard.fullName));
    keys.add(normKey(standard.id));
    keys.add(normKey(standard.label));
    keys.add(normKey(standard.fullName));
  }

  return [...keys].filter(Boolean);
}

/** True when a section title or cell value matches the selected format. */
export function valueMatchesAdFormat(value, selectedAdFormatId, mediaType = "tv") {
  if (!selectedAdFormatId) return true;
  const raw = String(value || "").trim();
  if (!raw) return false;

  const keys = adFormatMatchKeys(selectedAdFormatId, mediaType);
  const valueNorm = norm(raw);
  const valueKey = normKey(raw);
  if (keys.includes(valueNorm) || keys.includes(valueKey)) return true;

  // Section title may equal the custom label exactly while id is custom:slug
  const standard = resolveStandardAdType(raw, mediaType);
  if (standard && !isCustomAdFormatId(selectedAdFormatId)) {
    return (
      standard.id === selectedAdFormatId ||
      normKey(standard.id) === normKey(selectedAdFormatId)
    );
  }

  if (isCustomAdFormatId(selectedAdFormatId)) {
    const asCustom = customAdFormatId(raw);
    return asCustom === selectedAdFormatId;
  }

  return false;
}

function getCell(row, columnId) {
  if (!row?.cells || !columnId) return "";
  const cell = row.cells.find((c) => c.columnId === columnId);
  return cell?.value != null ? String(cell.value).trim() : "";
}

/** Section is listed if it has a table (rates may still be empty). */
function sectionIsListed(section) {
  return (section.tables || []).length > 0;
}

function buildFormatEntry(label, mediaType, kind = "spot") {
  const trimmed = String(label || "").trim();
  if (!trimmed) return null;

  const standard = resolveStandardAdType(trimmed, mediaType);
  if (standard) {
    return {
      id: standard.id,
      label: standard.label,
      fullName: standard.fullName,
      description: standard.description || "",
      isCustom: false,
      kind: kind || "spot",
      icon: standard.icon || null,
    };
  }

  const id = customAdFormatId(trimmed);
  if (!id) return null;
  return {
    id,
    label: trimmed,
    fullName: trimmed,
    description: "Station-specific format from this rate card.",
    isCustom: true,
    kind: kind || "spot",
    icon: null,
  };
}

/**
 * Extract ad formats available on a rate card for the media planner.
 * @param {object} rateCard - with sections → tables → columns/rows/cells
 * @param {"tv"|"radio"|string} mediaType
 * @returns {Array<{id:string,label:string,fullName:string,description:string,isCustom:boolean}>}
 */
export function extractAdFormatsFromRateCard(rateCard, mediaType = "tv") {
  if (!rateCard) return [];

  const channel =
    String(mediaType || rateCard.listingType || "tv").toLowerCase() === "radio"
      ? "radio"
      : "tv";
  const catalog = catalogForMediaType(channel);
  const catalogOrder = catalog.map((t) => t.id);

  /** @type {Map<string, ReturnType<typeof buildFormatEntry>>} */
  const byId = new Map();

  const addLabel = (label, kind = "spot") => {
    const entry = buildFormatEntry(label, channel, kind);
    if (!entry) return;
    const existing = byId.get(entry.id);
    if (!existing) {
      byId.set(entry.id, entry);
      return;
    }
    // Prefer non-spot kind when the same label appears on a flat/length/package section
    if (existing.kind === "spot" && kind && kind !== "spot") {
      byId.set(entry.id, { ...existing, kind });
    }
  };

  for (const section of rateCard.sections || []) {
    if (!sectionIsListed(section)) continue;
    const kind = resolveSectionKind(section);

    const title = String(section.title || "").trim();
    // Skip generic section titles that aren't really formats
    if (title && !/^(rates?|pricing|airtime|general|main)$/i.test(title)) {
      addLabel(title, kind);
    }

    for (const table of section.tables || []) {
      const adTypeCol = findAdTypeColumn(table);
      if (!adTypeCol) continue;
      for (const row of table.rows || []) {
        const cellVal = getCell(row, adTypeCol.id);
        // Skip generic "custom" cell markers — section title is the real format name
        if (
          cellVal &&
          !/^custom$/i.test(cellVal) &&
          norm(cellVal) !== norm(title)
        ) {
          addLabel(cellVal, kind);
        }
      }
    }
  }

  const formats = [...byId.values()];
  formats.sort((a, b) => {
    const ai = catalogOrder.indexOf(a.id);
    const bi = catalogOrder.indexOf(b.id);
    const aRank = a.isCustom ? 1000 : ai === -1 ? 500 : ai;
    const bRank = b.isCustom ? 1000 : bi === -1 ? 500 : bi;
    if (aRank !== bRank) return aRank - bRank;
    return a.label.localeCompare(b.label);
  });

  return formats;
}
