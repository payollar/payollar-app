import assert from "node:assert/strict";
import test from "node:test";
import { planStatusAfterApprovals } from "./approval.js";
import { applyOverdueState } from "./overdue.js";
import { selectReminders } from "./reminders.js";
import { releaseBookingFromPlan } from "./release.js";
import { scheduleForCounter } from "./counter.js";
import { normalizePartnerSettings } from "./partner-settings.js";

const today = new Date("2026-06-10T12:00:00.000Z");

function plan() {
  return {
    status: "ACTIVE",
    deliveryStatus: "SCHEDULED",
    agreedPesewas: 10_000_000,
    paidPesewas: 4_000_000,
    outstandingPesewas: 6_000_000,
    depositPesewas: 4_000_000,
    installments: [
      { id: "i1", sequence: 1, amountPesewas: 4_000_000, paidPesewas: 4_000_000, status: "PAID", dueOn: "2026-06-01" },
      { id: "i2", sequence: 2, amountPesewas: 2_000_000, paidPesewas: 0, status: "SCHEDULED", dueOn: "2026-06-08" },
      { id: "i3", sequence: 3, amountPesewas: 4_000_000, paidPesewas: 0, status: "SCHEDULED", dueOn: "2026-06-20" },
    ],
    milestones: [
      { id: "m1", planBookingId: "b1", sequence: 1, status: "SCHEDULED", amountPesewas: 4_000_000, fundedPesewas: 4_000_000, pauseInstructed: false },
      { id: "m2", planBookingId: "b1", sequence: 2, status: "AWAITING_FUNDING", amountPesewas: 6_000_000, fundedPesewas: 0, pauseInstructed: false },
    ],
  };
}

test("payment stays closed until every live booking is accepted", () => {
  const bookings = [
    { flexEligible: true, fullPayRequired: false, approvals: [{ status: "ACCEPTED" }] },
    { flexEligible: true, fullPayRequired: false, approvals: [{ status: "PENDING" }] },
  ];
  assert.equal(planStatusAfterApprovals({ status: "PENDING_APPROVAL", bookings }), "PENDING_APPROVAL");
  bookings[1].approvals[0].status = "ACCEPTED";
  assert.equal(planStatusAfterApprovals({ status: "PENDING_APPROVAL", bookings }), "PENDING_DEPOSIT");
  assert.equal(
    planStatusAfterApprovals({
      status: "PENDING_APPROVAL",
      bookings: [{ flexEligible: true, fullPayRequired: true, approvals: [{ status: "DECLINED" }] }],
    }),
    "CANCELLED"
  );
  assert.equal(planStatusAfterApprovals({ status: "ACTIVE", bookings }), "ACTIVE");
});

test("an overdue installment pauses only unfunded weeks", () => {
  const source = plan();
  const next = applyOverdueState({ ...source, today });
  assert.equal(next.installments[1].status, "OVERDUE");
  assert.equal(next.installments[2].status, "SCHEDULED");
  assert.equal(next.status, "SUSPENDED");
  assert.equal(next.deliveryStatus, "PARTIALLY_PAUSED");
  assert.equal(next.milestones[0].status, "SCHEDULED");
  assert.equal(next.milestones[0].pauseInstructed, false);
  assert.equal(next.milestones[1].status, "AWAITING_FUNDING");
  assert.equal(next.milestones[1].pauseInstructed, true);
});

test("a future installment does not pause the plan", () => {
  const source = plan();
  source.installments[1].dueOn = "2026-06-18";
  const next = applyOverdueState({ ...source, today });
  assert.equal(next.status, "ACTIVE");
  assert.equal(next.milestones[1].pauseInstructed, false);
});

test("reminders match the 7, 3, 1, and due-day marks", () => {
  const installments = [
    { id: "a", planId: "p", status: "SCHEDULED", amountPesewas: 100, paidPesewas: 0, dueOn: "2026-06-17" },
    { id: "b", planId: "p", status: "SCHEDULED", amountPesewas: 100, paidPesewas: 0, dueOn: "2026-06-13" },
    { id: "c", planId: "p", status: "SCHEDULED", amountPesewas: 100, paidPesewas: 0, dueOn: "2026-06-11" },
    { id: "d", planId: "p", status: "SCHEDULED", amountPesewas: 100, paidPesewas: 0, dueOn: "2026-06-10" },
    { id: "e", planId: "p", status: "PAID", amountPesewas: 100, paidPesewas: 100, dueOn: "2026-06-10" },
    { id: "f", planId: "p", status: "SCHEDULED", amountPesewas: 100, paidPesewas: 0, dueOn: "2026-06-12" },
  ];
  const kinds = selectReminders(installments, today).map((item) => `${item.installmentId}:${item.kind}`);
  assert.deepEqual(kinds, ["a:D7", "b:D3", "c:D1", "d:D0"]);
});

test("declining a booking removes only its unpaid value", () => {
  const source = plan();
  const booking = { id: "b1", agreedPesewas: 10_000_000, fundedPesewas: 4_000_000 };
  const released = releaseBookingFromPlan({
    plan: source,
    booking,
    milestones: source.milestones,
    installments: source.installments,
  });
  assert.equal(released.releasedPesewas, 6_000_000);
  assert.equal(released.plan.agreedPesewas, 4_000_000);
  assert.equal(released.plan.outstandingPesewas, 0);
  assert.equal(released.booking.fullPayRequired, true);
  assert.equal(released.milestones[0].status, "SCHEDULED");
  assert.equal(released.milestones[1].status, "CANCELLED");
  assert.equal(released.installments[1].status, "CANCELLED");
  assert.equal(released.installments[2].status, "CANCELLED");
  assert.equal(released.installments[0].status, "PAID");
});

test("an accepted counter keeps the schedule equal to the campaign value", () => {
  const next = scheduleForCounter({
    agreedPesewas: 10_000_000,
    currentDepositPesewas: 4_000_000,
    depositBps: 6000,
    frequency: "WEEKLY",
    startsOn: "2026-06-01",
    weeks: 4,
  });
  assert.equal(next.depositPesewas, 6_000_000);
  assert.equal(next.schedule.reduce((sum, line) => sum + line.principalPesewas, 0), 10_000_000);
});

test("a listing override can turn Flex off", () => {
  const settings = normalizePartnerSettings({
    scope: "LISTING",
    targetId: "listing-1",
    acceptsFlex: false,
    minDepositPercent: 50,
    frequencies: ["WEEKLY", "NOPE"],
  });
  assert.equal(settings.acceptsFlex, false);
  assert.equal(settings.minDepositBps, 5000);
  assert.deepEqual(settings.allowedFrequencies, ["WEEKLY"]);
});
