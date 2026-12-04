import { randomBytes } from "crypto";

/**
 * Creator Affiliate Program.
 * Creators invite other creators and clients with a unique link (/sign-up?ref=CODE).
 * Rewards are credits (1 credit ≈ GH₵1) paid into the creator wallet, which the
 * existing payout flow turns into bank / MoMo payouts. Change amounts here only.
 */

export const AFFILIATE_COOKIE = "payollar_ref";
export const AFFILIATE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** Referrer reward when a referred creator gets verified. */
export const REWARD_CREATOR_VERIFIED = 50;
/** Bonus the referred creator gets when they verify (on top of welcome credits). */
export const BONUS_CREATOR_VERIFIED = 25;
/** Referrer reward when a referred client posts their first live campaign. */
export const REWARD_CLIENT_CAMPAIGN = 40;
/** Bonus the referred client gets when they post their first live campaign. */
export const BONUS_CLIENT_CAMPAIGN = 10;
/** Extra credits every MILESTONE_EVERY qualified referrals. */
export const MILESTONE_BONUS = 50;
export const MILESTONE_EVERY = 5;

export const AFFILIATE_TIERS = [
  { id: "STARTER", label: "Starter", min: 0, blurb: "Every qualified referral earns standard rewards." },
  { id: "RISING", label: "Rising", min: 5, blurb: "Unlock the Rising badge on your affiliate dashboard." },
  { id: "PRO", label: "Pro", min: 10, blurb: "Pro creators get priority review on their own verifications." },
  { id: "ELITE", label: "Elite", min: 25, blurb: "Elite creators get featured in the talent listings rotation." },
];

export function affiliateTierForCount(qualifiedCount = 0) {
  let current = AFFILIATE_TIERS[0];
  for (const tier of AFFILIATE_TIERS) {
    if (qualifiedCount >= tier.min) current = tier;
  }
  const index = AFFILIATE_TIERS.findIndex((tier) => tier.id === current.id);
  const next = AFFILIATE_TIERS[index + 1] || null;
  return { current, next };
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // No 0, O, 1, I — less confusion.

export function generateReferralCode() {
  const bytes = randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeReferralCode(raw) {
  const code = String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (code.length < 4 || code.length > 20) return null;
  if (!/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(code)) return null;
  return code;
}

/** Words creators can't claim as a referral code (impersonation / support lookalikes). */
export const RESERVED_CODES = new Set([
  "ADMIN", "PAYOLLAR", "SUPPORT", "BILLING", "AFFILIATE", "REFERRAL", "INVITE",
  "OFFICIAL", "TEAM", "STAFF", "MODERATION", "VERIFIED", "HELP", "INFO",
  "BRAND", "CREATOR", "TALENT", "CEO", "FOUNDER", "SECURITY", "ABUSE", "COMPLAINT",
]);

/**
 * Validate a creator-chosen code.
 * Returns { ok: true, value } or { ok: false, error }.
 */
export function validateCustomReferralCode(raw) {
  const value = String(raw || "").trim().toUpperCase();
  if (!value) return { ok: false, error: "Choose a code first." };
  if (value.length < 4) return { ok: false, error: "Use at least 4 characters." };
  if (value.length > 20) return { ok: false, error: "Keep it to 20 characters or fewer." };
  if (!/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(value)) {
    return {
      ok: false,
      error: "Use letters, numbers, hyphens and underscores — and don't start or end with one.",
    };
  }
  if (/^\d+$/.test(value)) return { ok: false, error: "Add at least one letter so it's memorable." };
  if (value.includes("PAYOLLAR")) return { ok: false, error: "Codes can't contain \"payollar\"." };
  if (RESERVED_CODES.has(value)) return { ok: false, error: "That word is reserved. Try something more unique." };
  return { ok: true, value };
}

/** Parse the referral cookie out of a raw Cookie header (used in server actions). */
export function readReferralCookie(cookieHeader) {
  if (!cookieHeader) return null;
  for (const part of String(cookieHeader).split(";")) {
    const [name, ...rest] = part.split("=");
    if (name?.trim() === AFFILIATE_COOKIE) {
      return normalizeReferralCode(decodeURIComponent(rest.join("=").trim()));
    }
  }
  return null;
}

export function affiliateLink(code, origin) {
  const base = String(origin || "").replace(/\/$/, "");
  return `${base}/sign-up?ref=${encodeURIComponent(code)}`;
}

export function shareText(code, origin) {
  return `I'm earning on Payollar as a creator — join with my invite and we both get credits: ${affiliateLink(code, origin)}`;
}

export function creditsToGhs(credits) {
  return `GH₵ ${Number(credits || 0).toLocaleString("en-GH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function rewardForRole(role) {
  if (role === "CREATOR") return { referrer: REWARD_CREATOR_VERIFIED, referred: BONUS_CREATOR_VERIFIED };
  if (role === "CLIENT") return { referrer: REWARD_CLIENT_CAMPAIGN, referred: BONUS_CLIENT_CAMPAIGN };
  return { referrer: 0, referred: 0 };
}
