import { ghsToPesewas } from "./money.js";
import { partnerScopeKey } from "./policy-defaults.js";

const FREQUENCIES = ["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"];

function optionalBps(value, label) {
  if (value == null || value === "") return null;
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error(`${label} must be between 0 and 100`);
  }
  return Math.round(percent * 100);
}

function optionalDays(value) {
  if (value == null || value === "") return null;
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new Error("Maximum duration must be between 1 and 365 days");
  }
  return days;
}

function optionalPesewas(value) {
  if (value == null || value === "") return null;
  return ghsToPesewas(value);
}

export function normalizePartnerSettings(input) {
  const scope = input.scope;
  if (!["ACCOUNT", "LISTING", "PACKAGE", "RATE_CARD"].includes(scope)) {
    throw new Error("Choose an account, listing, package, or rate card");
  }
  const frequencies = Array.isArray(input.frequencies)
    ? [...new Set(input.frequencies.filter((item) => FREQUENCIES.includes(item)))]
    : [];
  return {
    scope,
    targetId: input.targetId ? String(input.targetId) : null,
    acceptsFlex: Boolean(input.acceptsFlex),
    minDepositBps: optionalBps(input.minDepositPercent, "Minimum deposit"),
    minBookingPesewas: optionalPesewas(input.minBookingGhs),
    maxDurationDays: optionalDays(input.maxDurationDays),
    upfrontBps: optionalBps(input.upfrontPercent, "Upfront share"),
    allowedFrequencies: frequencies,
    cancellationNote: input.cancellationNote ? String(input.cancellationNote).trim().slice(0, 500) : null,
  };
}

export function settingsScopeKey(partner, settings) {
  if (settings.scope === "ACCOUNT") {
    if (partner.agencyId) return partnerScopeKey({ agencyId: partner.agencyId });
    return partnerScopeKey({ creatorId: partner.creatorId });
  }
  if (!settings.targetId) throw new Error("Choose which listing, package, or rate card this applies to");
  if (settings.scope === "LISTING") return partnerScopeKey({ listingId: settings.targetId });
  if (settings.scope === "PACKAGE") return partnerScopeKey({ packageId: settings.targetId });
  return partnerScopeKey({ rateCardId: settings.targetId });
}

export function presentPartnerSettings(row) {
  if (!row) return null;
  return {
    id: row.id,
    scope: row.scope,
    scopeKey: row.scopeKey,
    listingId: row.listingId,
    packageId: row.packageId,
    rateCardId: row.rateCardId,
    acceptsFlex: row.acceptsFlex,
    minDepositPercent: row.minDepositBps == null ? null : row.minDepositBps / 100,
    minBookingGhs: row.minBookingPesewas == null ? null : row.minBookingPesewas / 100,
    maxDurationDays: row.maxDurationDays,
    upfrontPercent: row.upfrontBps == null ? null : row.upfrontBps / 100,
    frequencies: row.allowedFrequencies || [],
    cancellationNote: row.cancellationNote || "",
  };
}
