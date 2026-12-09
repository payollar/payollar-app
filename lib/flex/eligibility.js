import { bpsOfCeil, splitPesewas } from "./money.js";
import { clientDepositBps, partnerScopeKey } from "./policy-defaults.js";
import { daysInclusive, durationWeeksFrom } from "./schedule.js";

export function resolveClientCategory({
  verificationStatus,
  paidInvoiceCount = 0,
  overdueInstallmentCount = 0,
  adminCategory = null,
  trustedAfter = 3,
}) {
  if (["NEW", "VERIFIED", "TRUSTED", "PREMIUM", "ENTERPRISE"].includes(adminCategory)) {
    return adminCategory;
  }
  if (overdueInstallmentCount > 0) return "NEW";
  if (verificationStatus !== "VERIFIED") return "NEW";
  if (paidInvoiceCount >= trustedAfter) return "TRUSTED";
  return "VERIFIED";
}

/**
 * Account settings apply first. Listing, package, and rate card rows
 * overwrite only the fields they set.
 */
export function resolvePartnerRules(booking, settingsByScopeKey = {}) {
  const keys = [];
  if (booking.agencyId) keys.push(partnerScopeKey({ agencyId: booking.agencyId }));
  if (booking.creatorId) keys.push(partnerScopeKey({ creatorId: booking.creatorId }));
  if (booking.listingId) keys.push(partnerScopeKey({ listingId: booking.listingId }));
  if (booking.packageId) keys.push(partnerScopeKey({ packageId: booking.packageId }));
  if (booking.rateCardId) keys.push(partnerScopeKey({ rateCardId: booking.rateCardId }));

  const rows = keys.map((key) => settingsByScopeKey[key]).filter(Boolean);
  if (rows.length === 0) {
    return { optedIn: false, acceptsFlex: false };
  }

  const merged = {
    optedIn: true,
    acceptsFlex: false,
    minDepositBps: null,
    minBookingPesewas: null,
    maxDurationDays: null,
    upfrontBps: null,
    allowedFrequencies: null,
  };

  for (const row of rows) {
    if (typeof row.acceptsFlex === "boolean") merged.acceptsFlex = row.acceptsFlex;
    if (row.minDepositBps != null) merged.minDepositBps = row.minDepositBps;
    if (row.minBookingPesewas != null) merged.minBookingPesewas = row.minBookingPesewas;
    if (row.maxDurationDays != null) merged.maxDurationDays = row.maxDurationDays;
    if (row.upfrontBps != null) merged.upfrontBps = row.upfrontBps;
    if (Array.isArray(row.allowedFrequencies) && row.allowedFrequencies.length > 0) {
      merged.allowedFrequencies = row.allowedFrequencies;
    }
  }

  return merged;
}

export function evaluateBooking({
  booking,
  policy,
  clientCategory,
  frequency,
  settingsByScopeKey,
  campaignWeeks,
}) {
  const agreedPesewas = booking.agreedPesewas;
  if (booking.clientBlocked) {
    return {
      flexEligible: false,
      fullPayRequired: true,
      reason: "client_restricted",
      agreedPesewas,
      requiredDepositPesewas: agreedPesewas,
      rules: { optedIn: false, acceptsFlex: false },
    };
  }
  const rules = resolvePartnerRules(booking, settingsByScopeKey);
  const mediaRule = policy.mediaDefaults?.[booking.mediaType] || null;
  const weeks = durationWeeksFrom({
    durationWeeks: booking.durationWeeks || campaignWeeks,
    startsOn: booking.startsOn,
    endsOn: booking.endsOn,
    dayCount: booking.dayCount,
  });
  const spanDays =
    daysInclusive(booking.startsOn, booking.endsOn) ||
    (weeks ? weeks * 7 : null);

  const decline = (reason) => ({
    flexEligible: false,
    fullPayRequired: true,
    reason,
    agreedPesewas,
    requiredDepositPesewas: agreedPesewas,
    rules,
  });

  if (!rules.acceptsFlex) return decline("partner_not_opted_in");

  const clientBps = clientDepositBps(policy, clientCategory);
  if (clientBps == null) return decline("enterprise_terms_required");

  if (rules.minBookingPesewas != null && agreedPesewas < rules.minBookingPesewas) {
    return decline("below_minimum_value");
  }

  const maxDays = rules.maxDurationDays ?? policy.maxDurationDays;
  if (spanDays != null && maxDays != null && spanDays > maxDays) {
    return decline("duration_exceeds_limit");
  }

  const allowed = rules.allowedFrequencies?.length
    ? rules.allowedFrequencies
    : policy.allowedFrequencies;
  if (frequency && allowed?.length && !allowed.includes(frequency)) {
    return decline("frequency_not_accepted");
  }

  const categoryDeposit = bpsOfCeil(agreedPesewas, clientBps);
  const mediaBps = rules.minDepositBps ?? mediaRule?.depositBps ?? clientBps;
  const mediaDeposit = bpsOfCeil(agreedPesewas, mediaBps);
  const upfrontFromBps = rules.upfrontBps ? bpsOfCeil(agreedPesewas, rules.upfrontBps) : 0;
  const weekCount = weeks || campaignWeeks || 1;
  const firstSlice = weekCount > 1 ? splitPesewas(agreedPesewas, weekCount)[0] : 0;
  const upfrontPesewas = booking.cannotPause
    ? agreedPesewas
    : Math.max(booking.upfrontPesewas || 0, upfrontFromBps, firstSlice);

  const requiredDepositPesewas = Math.min(
    agreedPesewas,
    Math.max(categoryDeposit, mediaDeposit, upfrontPesewas)
  );

  return {
    flexEligible: true,
    fullPayRequired: false,
    reason: null,
    agreedPesewas,
    requiredDepositPesewas,
    minimumDepositBps: mediaBps > clientBps ? mediaBps : clientBps,
    rules,
    weeks,
  };
}
