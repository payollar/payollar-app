/** Deposit minimums in basis points. 5000 = 50%. Enterprise stays unset until an admin agreement exists. */
export const DEFAULT_CLIENT_DEPOSIT_BPS = {
  NEW: 5000,
  VERIFIED: 4000,
  TRUSTED: 3000,
  PREMIUM: 2000,
  ENTERPRISE: null,
};

/**
 * Category starting points. A partner setting, when present, is stricter
 * than these. Content production uses the influencer milestone shape until
 * that work has its own media type.
 */
export const DEFAULT_MEDIA_RULES = {
  TV: { depositBps: 4000, frequency: "WEEKLY" },
  RADIO: { depositBps: 3000, frequency: "WEEKLY" },
  BILLBOARD: { depositBps: 6000, frequency: "MILESTONE" },
  DIGITAL: { depositBps: 4000, frequency: "WEEKLY" },
  INFLUENCER_MARKETING: { depositBps: 5000, frequency: "MILESTONE" },
  VIDEO_CLIPPING: { depositBps: 5000, frequency: "MILESTONE" },
};

export const DEFAULT_FLEX_FREQUENCIES = ["WEEKLY", "BIWEEKLY", "MONTHLY"];

/** Verified clients with at least this many paid media invoices quote as trusted. */
export const TRUSTED_PAID_INVOICE_COUNT = 3;

const CLIENT_DEPOSIT_FIELDS = {
  NEW: "newClientDepositBps",
  VERIFIED: "verifiedClientDepositBps",
  TRUSTED: "trustedClientDepositBps",
  PREMIUM: "premiumClientDepositBps",
  ENTERPRISE: "enterpriseClientDepositBps",
};

export function clientDepositBps(policy, category) {
  const field = CLIENT_DEPOSIT_FIELDS[category];
  if (!field) return null;
  const value = policy[field];
  return value == null ? null : value;
}

export const DEFAULT_FLEX_POLICY = {
  key: "default",
  currency: "GHS",
  adminFeeBps: 0,
  newClientDepositBps: DEFAULT_CLIENT_DEPOSIT_BPS.NEW,
  verifiedClientDepositBps: DEFAULT_CLIENT_DEPOSIT_BPS.VERIFIED,
  trustedClientDepositBps: DEFAULT_CLIENT_DEPOSIT_BPS.TRUSTED,
  premiumClientDepositBps: DEFAULT_CLIENT_DEPOSIT_BPS.PREMIUM,
  enterpriseClientDepositBps: DEFAULT_CLIENT_DEPOSIT_BPS.ENTERPRISE,
  mediaDefaults: DEFAULT_MEDIA_RULES,
  allowedFrequencies: DEFAULT_FLEX_FREQUENCIES,
  maxDurationDays: 180,
  reminderDays: [7, 3, 1, 0],
};

/** Account, then listing, then package or rate card. The later match wins. */
export function partnerScopeKey({ agencyId, creatorId, listingId, packageId, rateCardId }) {
  if (rateCardId) return `ratecard:${rateCardId}`;
  if (packageId) return `package:${packageId}`;
  if (listingId) return `listing:${listingId}`;
  if (creatorId) return `creator:${creatorId}`;
  if (agencyId) return `agency:${agencyId}`;
  throw new Error("A Flex partner setting needs an agency, creator, listing, package, or rate card");
}
