import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FLEX_POLICY } from "./policy-defaults.js";
import { quoteFlexPlan } from "./quote.js";
import { sumPesewas } from "./money.js";

const optedIn = {
  acceptsFlex: true,
  minDepositBps: null,
  minBookingPesewas: null,
  maxDurationDays: null,
  upfrontBps: null,
  allowedFrequencies: [],
};

test("100,000 cedis at 40% over 4 weeks", () => {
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

  assert.equal(quote.flex.eligible, true);
  assert.equal(quote.flex.depositGhs, 40000);
  assert.equal(quote.flex.depositAdjusted, false);
  assert.deepEqual(
    quote.flex.schedule.map((line) => [line.label, line.principalGhs, line.dueOn]),
    [
      ["Initial deposit", 40000, "2026-01-05"],
      ["Installment 2", 20000, "2026-01-12"],
      ["Installment 3", 20000, "2026-01-19"],
      ["Final installment", 20000, "2026-01-26"],
    ]
  );
  assert.equal(quote.flex.finalSettlementOn, "2026-01-26");
  assert.equal(sumPesewas(quote.flex.schedule.map((line) => line.principalPesewas)), 10_000_000);
  assert.equal(quote.flex.schedule[0].platformFeePesewas, 400_000);
  assert.equal(quote.flex.totals.platformFeePesewas, 1_000_000);
  assert.equal(quote.flex.totals.adminFeePesewas, 0);
  assert.equal(
    quote.flex.totals.chargePesewas,
    sumPesewas(quote.flex.schedule.map((line) => line.chargePesewas))
  );
  // Each installment is grossed up on its own. The sum can differ by a pesewa
  // from one Paystack charge of the whole campaign.
  assert.equal(quote.flex.totals.chargePesewas, 11_218_765);
  assert.equal(quote.fullPay.length, 0);
  const week1 = quote.flex.milestones.find((milestone) => milestone.sequence === 1);
  assert.equal(week1.fundingStatus, "FULLY_FUNDED");
  const week4 = quote.flex.milestones.find((milestone) => milestone.sequence === 4);
  assert.equal(week4.fundingStatus, "UNFUNDED");
});

test("remainder pesewas sit on the final installment", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "PREMIUM",
    frequency: "WEEKLY",
    depositBps: 3000,
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: {
      "agency:radio": { ...optedIn, minDepositBps: 3000 },
    },
    bookings: [
      {
        key: "radio",
        mediaType: "RADIO",
        agreedPesewas: 100,
        agencyId: "radio",
      },
    ],
  });

  assert.deepEqual(
    quote.flex.schedule.map((line) => line.principalPesewas),
    [30, 23, 23, 24]
  );
  assert.equal(sumPesewas(quote.flex.schedule.map((line) => line.principalPesewas)), 100);
});

test("a partner who has not opted in is quoted for full payment", () => {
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
        mediaType: "TV",
        agreedGhs: 100000,
        agencyId: "joy",
      },
      {
        key: "board",
        title: "Airport billboard",
        mediaType: "BILLBOARD",
        agreedGhs: 20000,
        agencyId: "outdoor",
      },
    ],
  });

  assert.equal(quote.flex.agreedGhs, 100000);
  assert.equal(quote.flex.schedule.length, 4);
  assert.equal(quote.fullPay.length, 1);
  assert.equal(quote.fullPay[0].key, "board");
  assert.equal(quote.fullPay[0].reason, "partner_not_opted_in");
  assert.equal(quote.fullPay[0].principalGhs, 20000);
  assert.equal(quote.bookings.find((booking) => booking.key === "board").flexEligible, false);
});

test("a listing rejection overrides an account opt-in", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: {
      "agency:joy": optedIn,
      "listing:prime": { ...optedIn, acceptsFlex: false },
    },
    bookings: [
      {
        key: "tv",
        mediaType: "TV",
        agreedGhs: 10000,
        agencyId: "joy",
        listingId: "prime",
      },
    ],
  });

  assert.equal(quote.flex.eligible, false);
  assert.equal(quote.fullPay[0].reason, "partner_not_opted_in");
});

test("a requested deposit below the minimum is raised", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    depositBps: 2000,
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: { "agency:joy": { ...optedIn, minDepositBps: 6000 } },
    bookings: [
      {
        key: "tv",
        mediaType: "TV",
        agreedGhs: 100000,
        agencyId: "joy",
      },
    ],
  });

  assert.equal(quote.flex.depositAdjusted, true);
  assert.equal(quote.flex.depositGhs, 60000);
  assert.equal(sumPesewas(quote.flex.schedule.map((line) => line.principalPesewas)), 10_000_000);
});

test("a one-week campaign still follows the deposit slider", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "WEEKLY",
    depositBps: 4000,
    startsOn: "2026-11-26T00:00:00.000Z",
    endsOn: "2026-11-26T00:00:00.000Z",
    settingsByScopeKey: { "agency:joy": optedIn },
    bookings: [
      {
        key: "tv",
        title: "TV3",
        mediaType: "TV",
        agreedGhs: 16800,
        agencyId: "joy",
        dayCount: 1,
        startsOn: "2026-11-26T00:00:00.000Z",
        endsOn: "2026-11-26T00:00:00.000Z",
      },
    ],
  });

  assert.equal(quote.durationWeeks, 1);
  assert.equal(quote.flex.depositAdjusted, false);
  assert.equal(quote.flex.depositGhs, 6720);
  assert.ok(quote.flex.schedule.length > 1);
});

test("a dated campaign keeps the deposit the client asked for", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "VERIFIED",
    frequency: "MONTHLY",
    depositBps: 5000,
    startsOn: "2026-11-26T00:00:00.000Z",
    endsOn: "2026-12-23T00:00:00.000Z",
    settingsByScopeKey: { "agency:joy": optedIn },
    bookings: [
      {
        key: "tv",
        title: "TV3",
        mediaType: "TV",
        agreedGhs: 16800,
        agencyId: "joy",
        startsOn: "2026-11-26T00:00:00.000Z",
        endsOn: "2026-12-23T00:00:00.000Z",
      },
    ],
  });

  assert.equal(quote.durationWeeks, 4);
  assert.equal(quote.flex.depositAdjusted, false);
  assert.equal(quote.flex.depositGhs, 8400);
  assert.ok(quote.flex.schedule.length > 1);
});

test("work that cannot be paused is funded before launch", () => {
  const quote = quoteFlexPlan({
    policy: DEFAULT_FLEX_POLICY,
    clientCategory: "PREMIUM",
    frequency: "WEEKLY",
    depositBps: 2000,
    startsOn: "2026-01-05",
    durationWeeks: 4,
    settingsByScopeKey: { "agency:board": optedIn },
    bookings: [
      {
        key: "board",
        mediaType: "BILLBOARD",
        agreedGhs: 10000,
        agencyId: "board",
        cannotPause: true,
      },
    ],
  });

  assert.equal(quote.flex.schedule.length, 1);
  assert.equal(quote.flex.depositGhs, 10000);
  assert.equal(quote.flex.finalSettlementOn, "2026-01-05");
});
