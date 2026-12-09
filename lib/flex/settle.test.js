import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FLEX_POLICY } from "./policy-defaults.js";
import { quoteFlexPlan } from "./quote.js";
import { feesOnPesewas } from "./fees.js";
import { buildSettlementResult, nextFlexCharge } from "./settle.js";

const optedIn = {
  acceptsFlex: true,
  minDepositBps: null,
  minBookingPesewas: null,
  maxDurationDays: null,
  upfrontBps: null,
  allowedFrequencies: [],
};

function planFixture() {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    depositBps: 4000,
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: { "agency:joy": optedIn },
    bookings: [
      {
        key: "tv",
        title: "TV3 January",
        mediaType: "TV",
        agreedGhs: 100000,
        agencyId: "joy",
      },
    ],
  });

  const plan = {
    status: "PENDING_DEPOSIT",
    deliveryStatus: "AWAITING_FUNDING",
    agreedPesewas: quote.flex.agreedPesewas,
    paidPesewas: 0,
    platformFeeBps: 1000,
    adminFeeBps: 0,
    processingFeeBps: 195,
  };
  const installments = quote.flex.schedule.map((line) => ({
    id: `inst-${line.sequence}`,
    sequence: line.sequence,
    amountPesewas: line.principalPesewas,
    paidPesewas: 0,
    status: "SCHEDULED",
  }));
  const milestones = quote.flex.milestones.map((milestone, index) => ({
    id: `ms-${index + 1}`,
    planBookingId: "booking-1",
    sequence: milestone.sequence,
    amountPesewas: milestone.amountPesewas,
    fundedPesewas: 0,
    dueOn: milestone.dueOn,
    status: "AWAITING_FUNDING",
  }));
  const bookings = [
    {
      id: "booking-1",
      title: "TV3 January",
      agreedPesewas: 10_000_000,
      fundedPesewas: 0,
      fundingStatus: "UNFUNDED",
    },
  ];
  return { quote, plan, installments, milestones, bookings };
}

test("deposit then installment fund only the weeks that are covered", () => {
  const { quote, plan, installments, milestones, bookings } = planFixture();
  const deposit = quote.flex.schedule[0];
  const first = buildSettlementResult({
    plan,
    installments,
    milestones,
    bookings,
    payment: {
      status: "PENDING",
      amountPesewas: deposit.chargePesewas,
      principalPesewas: deposit.principalPesewas,
      verifiedPesewas: deposit.chargePesewas,
    },
  });

  assert.equal(first.duplicate, false);
  assert.equal(first.status, "PARTIALLY_PAID");
  assert.equal(first.deliveryStatus, "AWAITING_FUNDING");
  assert.equal(first.paidPesewas, 4_000_000);
  assert.equal(first.outstandingPesewas, 6_000_000);
  assert.equal(first.milestones[0].status, "SCHEDULED");
  assert.equal(first.milestones[3].status, "AWAITING_FUNDING");
  assert.equal(first.milestones[3].fundedPesewas, 0);
  assert.equal(first.bookings[0].fundingStatus, "PARTIALLY_FUNDED");

  const secondPrincipal = 2_000_000;
  const secondFees = feesOnPesewas(secondPrincipal);
  const second = buildSettlementResult({
    plan: {
      ...plan,
      status: first.status,
      paidPesewas: first.paidPesewas,
      deliveryStatus: first.deliveryStatus,
    },
    installments: first.installments,
    milestones: first.milestones,
    bookings: first.bookings,
    payment: {
      status: "PENDING",
      amountPesewas: secondFees.chargePesewas,
      principalPesewas: secondPrincipal,
      verifiedPesewas: secondFees.chargePesewas,
    },
  });

  assert.equal(second.paidPesewas, 6_000_000);
  assert.equal(second.outstandingPesewas, 4_000_000);
  assert.equal(second.deliveryStatus, "AWAITING_FUNDING");
  assert.equal(second.milestones[3].fundingStatus, "UNFUNDED");
  assert.equal(second.installments[1].status, "PAID");
  assert.equal(second.deltas.reduce((sum, delta) => sum + delta.amountPesewas, 0), secondPrincipal);
});

test("a verified payment is not applied twice", () => {
  const { plan, installments, milestones, bookings } = planFixture();
  const result = buildSettlementResult({
    plan: { ...plan, paidPesewas: 4_000_000, status: "PARTIALLY_PAID" },
    installments,
    milestones,
    bookings,
    payment: { status: "VERIFIED", amountPesewas: 1, principalPesewas: 1, verifiedPesewas: 1 },
  });
  assert.equal(result.duplicate, true);
  assert.equal(result.paidPesewas, undefined);
});

test("a mismatched Paystack amount is rejected", () => {
  const { quote, plan, installments, milestones, bookings } = planFixture();
  const deposit = quote.flex.schedule[0];
  const result = buildSettlementResult({
    plan,
    installments,
    milestones,
    bookings,
    payment: {
      status: "PENDING",
      amountPesewas: deposit.chargePesewas,
      principalPesewas: deposit.principalPesewas,
      verifiedPesewas: deposit.chargePesewas - 1,
    },
  });
  assert.equal(result.reject, true);
  assert.equal(result.reason, "amount_mismatch");
});

test("a payment that no longer fits the balance is rejected", () => {
  const { plan, installments, milestones, bookings } = planFixture();
  const fees = feesOnPesewas(100, { platformFeeBps: 1000, adminFeeBps: 0, processingFeeBps: 195 });
  const result = buildSettlementResult({
    plan: { ...plan, paidPesewas: 10_000_000, status: "COMPLETED" },
    installments: installments.map((installment) => ({
      ...installment,
      paidPesewas: installment.amountPesewas,
      status: "PAID",
    })),
    milestones,
    bookings,
    payment: {
      status: "PENDING",
      amountPesewas: fees.chargePesewas,
      principalPesewas: 100,
      verifiedPesewas: fees.chargePesewas,
    },
  });
  assert.equal(result.reject, true);
});

test("an amount that covers the balance settles it", () => {
  const charge = nextFlexCharge({
    plan: { agreedPesewas: 1000, paidPesewas: 400 },
    installments: [],
    kind: "PARTIAL",
    principalPesewas: 600,
  });
  assert.equal(charge.kind, "SETTLEMENT");
  assert.equal(charge.principalPesewas, 600);
});

test("follow-up charges use the next unpaid installment, not a client amount", () => {
  const charge = nextFlexCharge({
    plan: {
      agreedPesewas: 10_000_000,
      paidPesewas: 4_000_000,
      platformFeeBps: 1000,
      adminFeeBps: 0,
      processingFeeBps: 195,
    },
    installments: [
      { id: "a", sequence: 1, amountPesewas: 4_000_000, paidPesewas: 4_000_000 },
      { id: "b", sequence: 2, amountPesewas: 2_000_000, paidPesewas: 0 },
      { id: "c", sequence: 3, amountPesewas: 2_000_000, paidPesewas: 0 },
    ],
    kind: "INSTALLMENT",
    principalPesewas: 1,
  });
  assert.equal(charge.principalPesewas, 2_000_000);
  assert.equal(charge.installmentId, "b");
  assert.equal(charge.kind, "INSTALLMENT");
});
