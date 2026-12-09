import { DEFAULT_MEDIA_RULES } from "./policy-defaults.js";

const MEDIA_TYPES = Object.keys(DEFAULT_MEDIA_RULES);
const FREQUENCIES = ["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"];

function percentToBps(value, label, maxBps) {
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent < 0 || percent * 100 > maxBps) {
    throw new Error(`${label} is out of range`);
  }
  return Math.round(percent * 100);
}

/**
 * Edits the live policy used by new quotes. Does not rewrite accepted plans.
 */
export function normalizePolicyEdit(current, input) {
  const deposit = (field, label) =>
    percentToBps(input[field], label, 10000);

  const frequencies = Array.isArray(input.allowedFrequencies)
    ? [...new Set(input.allowedFrequencies.filter((item) => FREQUENCIES.includes(item)))]
    : current.allowedFrequencies;

  const mediaDefaults = { ...(current.mediaDefaults || DEFAULT_MEDIA_RULES) };
  for (const type of MEDIA_TYPES) {
    const row = input.media?.[type];
    if (!row) continue;
    const frequency = FREQUENCIES.includes(row.frequency) ? row.frequency : mediaDefaults[type]?.frequency;
    mediaDefaults[type] = {
      depositBps: percentToBps(row.depositPercent, type, 10000),
      frequency,
    };
  }

  const days = Number(input.maxDurationDays);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new Error("Maximum duration must be between 1 and 365 days");
  }

  const enterpriseBlank = input.enterpriseClientDepositPercent === "" || input.enterpriseClientDepositPercent == null;

  return {
    adminFeeBps: percentToBps(input.adminFeePercent ?? 0, "Admin fee", 1000),
    newClientDepositBps: deposit("newClientDepositPercent", "New client deposit"),
    verifiedClientDepositBps: deposit("verifiedClientDepositPercent", "Verified client deposit"),
    trustedClientDepositBps: deposit("trustedClientDepositPercent", "Trusted client deposit"),
    premiumClientDepositBps: deposit("premiumClientDepositPercent", "Premium client deposit"),
    enterpriseClientDepositBps: enterpriseBlank
      ? null
      : deposit("enterpriseClientDepositPercent", "Enterprise deposit"),
    mediaDefaults,
    allowedFrequencies: frequencies.length ? frequencies : current.allowedFrequencies,
    maxDurationDays: days,
    reminderDays: current.reminderDays,
  };
}

export function presentPolicy(policy) {
  const percent = (bps) => (bps == null ? "" : bps / 100);
  const media = {};
  for (const type of MEDIA_TYPES) {
    const row = policy.mediaDefaults?.[type] || DEFAULT_MEDIA_RULES[type];
    media[type] = {
      depositPercent: row.depositBps / 100,
      frequency: row.frequency,
    };
  }
  return {
    adminFeePercent: percent(policy.adminFeeBps),
    newClientDepositPercent: percent(policy.newClientDepositBps),
    verifiedClientDepositPercent: percent(policy.verifiedClientDepositBps),
    trustedClientDepositPercent: percent(policy.trustedClientDepositBps),
    premiumClientDepositPercent: percent(policy.premiumClientDepositBps),
    enterpriseClientDepositPercent: percent(policy.enterpriseClientDepositBps),
    maxDurationDays: policy.maxDurationDays,
    allowedFrequencies: policy.allowedFrequencies,
    reminderDays: policy.reminderDays,
    media,
  };
}
