import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FLEX_POLICY } from "./policy-defaults.js";
import { quoteFlexPlan } from "./quote.js";
import { resolveClientCategory } from "./eligibility.js";
import { normalizePolicyEdit } from "./policy-edit.js";
import { buildReversal } from "./reversal.js";
import { feesOnPesewas } from "./fees.js";

const optedIn = { acceptsFlex: true, allowedFrequencies: [] };

function quoteAt(policy) {
  return quoteFlexPlan({
    policy,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    depositBps: 4000,
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: { "agency:joy": optedIn },
    bookings: [{ key: "tv", title: "TV3", mediaType: "TV", agreedGhs: 100000, agencyId: "joy" }],
  });
}

test("raising the verified deposit changes a new quote and leaves an accepted plan", () => {
  const original = quoteAt(DEFAULT_FLEX_POLICY);
  assert.equal(original.flex.depositGhs, 40000);

  const edited = normalizePolicyEdit(DEFAULT_FLEX_POLICY, {
    ...presentPercents(DEFAULT_FLEX_POLICY),
    verifiedClientDepositPercent: 55,
    adminFeePercent: 1,
  });
  const next = quoteAt({ ...DEFAULT_FLEX_POLICY, ...edited });
  assert.equal(next.flex.depositGhs, 55000);
  assert.equal(next.flex.depositAdjusted, true);
  assert.ok(next.flex.totals.adminFeePesewas > 0);

  const accepted = { adminFeeBps: 0, platformFeeBps: 1000, processingFeeBps: 195 };
  const kept = feesOnPesewas(4_000_000, accepted);
  const ifReread = feesOnPesewas(4_000_000, { ...accepted, adminFeeBps: edited.adminFeeBps });
  assert.equal(kept.adminFeePesewas, 0);
  assert.notEqual(ifReread.adminFeePesewas, kept.adminFeePesewas);
});

test("an admin category overrides an overdue client", () => {
  assert.equal(
    resolveClientCategory({ verificationStatus: "VERIFIED", overdueInstallmentCount: 2, adminCategory: "TRUSTED" }),
    "TRUSTED"
  );
  assert.equal(
    resolveClientCategory({ verificationStatus: "VERIFIED", overdueInstallmentCount: 2 }),
    "NEW"
  );
});

test("a restricted client is quoted for full payment", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    durationWeeks: 4,
    startsOn: "2026-01-05",
    clientBlocked: true,
    settingsByScopeKey: { "agency:joy": optedIn },
    bookings: [{ key: "tv", title: "TV3", mediaType: "TV", agreedGhs: 1000, agencyId: "joy" }],
  });
  assert.equal(quote.flex.eligible, false);
  assert.equal(quote.fullPay[0].reason, "client_restricted");
});

test("a reversal reduces collected balance and refuses a closed plan", () => {
  const reversal = buildReversal({
    plan: { status: "ACTIVE", paidPesewas: 5000, outstandingPesewas: 5000 },
    amountPesewas: 1500,
    memo: "Wrong allocation",
  });
  assert.equal(reversal.paidPesewas, 3500);
  assert.equal(reversal.outstandingPesewas, 6500);
  assert.equal(reversal.entry.type, "REVERSAL");
  assert.throws(
    () => buildReversal({
      plan: { status: "COMPLETED", paidPesewas: 5000, outstandingPesewas: 0 },
      amountPesewas: 100,
      memo: "Too late",
    }),
    /closed/
  );
});

function presentPercents(policy) {
  return {
    adminFeePercent: policy.adminFeeBps / 100,
    newClientDepositPercent: policy.newClientDepositBps / 100,
    verifiedClientDepositPercent: policy.verifiedClientDepositBps / 100,
    trustedClientDepositPercent: policy.trustedClientDepositBps / 100,
    premiumClientDepositPercent: policy.premiumClientDepositBps / 100,
    enterpriseClientDepositPercent: "",
    maxDurationDays: policy.maxDurationDays,
    allowedFrequencies: policy.allowedFrequencies,
    media: Object.fromEntries(
      Object.entries(policy.mediaDefaults).map(([type, row]) => [
        type,
        { depositPercent: row.depositBps / 100, frequency: row.frequency },
      ])
    ),
  };
}
