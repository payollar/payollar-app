import { feesOnPesewas } from "./fees.js";
import { allocateDeposit } from "./schedule.js";
import { assertPesewas } from "./money.js";
import {
  assertTransition,
  DELIVERY_TRANSITIONS,
  FUNDING_TRANSITIONS,
  INSTALLMENT_TRANSITIONS,
  MILESTONE_TRANSITIONS,
  PLAN_TRANSITIONS,
  FlexStatusError,
} from "./status.js";

export class FlexSettleError extends Error {
  constructor(message) {
    super(message);
    this.name = "FlexSettleError";
  }
}

function walk(machine, from, steps) {
  let current = from;
  for (const step of steps) {
    if (current === step) continue;
    current = assertTransition(machine, current, step);
  }
  return current;
}

export function planStatusAfterPayment(status, outstandingPesewas) {
  if (outstandingPesewas < 0) {
    throw new FlexSettleError("Payment would make the balance negative");
  }
  if (outstandingPesewas === 0) {
    if (status === "COMPLETED") return status;
    if (status === "PENDING_DEPOSIT" || status === "SUSPENDED") {
      return walk(PLAN_TRANSITIONS, status, ["ACTIVE", "COMPLETED"]);
    }
    if (status === "ACTIVE" || status === "PARTIALLY_PAID" || status === "OVERDUE") {
      return walk(PLAN_TRANSITIONS, status, ["COMPLETED"]);
    }
  } else {
    if (status === "PARTIALLY_PAID") return status;
    if (status === "PENDING_DEPOSIT" || status === "SUSPENDED") {
      return walk(PLAN_TRANSITIONS, status, ["ACTIVE", "PARTIALLY_PAID"]);
    }
    if (status === "ACTIVE" || status === "OVERDUE") {
      return walk(PLAN_TRANSITIONS, status, ["PARTIALLY_PAID"]);
    }
  }
  throw new FlexStatusError(`Cannot collect a payment on a ${status} plan`);
}

/**
 * Principal for the next Paystack charge. A scheduled installment uses the
 * stored remainder, not an amount sent by the client.
 */
export function nextFlexCharge({ plan, installments, kind, principalPesewas = null }) {
  const outstanding = plan.agreedPesewas - plan.paidPesewas;
  if (outstanding <= 0) throw new FlexSettleError("This plan is already paid");

  if (kind === "SETTLEMENT") {
    return { kind, principalPesewas: outstanding, installmentId: null };
  }

  if (kind === "PARTIAL") {
    if (!Number.isInteger(principalPesewas) || principalPesewas <= 0) {
      throw new FlexSettleError("Enter an amount to pay");
    }
    if (principalPesewas >= outstanding) {
      return { kind: "SETTLEMENT", principalPesewas: outstanding, installmentId: null };
    }
    return { kind, principalPesewas, installmentId: null };
  }

  const next = [...installments]
    .sort((a, b) => a.sequence - b.sequence)
    .find((installment) => installment.paidPesewas < installment.amountPesewas);
  if (!next) throw new FlexSettleError("Nothing left to collect");
  return {
    kind: next.sequence === 1 && plan.paidPesewas === 0 ? "DEPOSIT" : "INSTALLMENT",
    principalPesewas: next.amountPesewas - next.paidPesewas,
    installmentId: next.id,
  };
}

export function applyPrincipalToInstallments(installments, principalPesewas) {
  let left = assertPesewas(principalPesewas);
  if (left <= 0) throw new FlexSettleError("Principal must be greater than zero");
  const ordered = [...installments].sort((a, b) => a.sequence - b.sequence);
  const next = ordered.map((installment) => ({ ...installment }));
  for (const installment of next) {
    if (left <= 0) break;
    const remaining = installment.amountPesewas - installment.paidPesewas;
    if (remaining <= 0) continue;
    const applied = Math.min(remaining, left);
    installment.paidPesewas += applied;
    left -= applied;
    const target = installment.paidPesewas >= installment.amountPesewas ? "PAID" : "PARTIALLY_PAID";
    installment.status = assertTransition(INSTALLMENT_TRANSITIONS, installment.status, target);
  }
  if (left > 0) throw new FlexSettleError("Payment exceeds the outstanding balance");
  return next;
}

/**
 * Apply one verified principal to a plan. A payment that is already VERIFIED
 * returns duplicate and does not change balances.
 */
export function buildSettlementResult({ plan, installments, milestones, bookings, payment }) {
  if (payment.status === "VERIFIED") {
    return { duplicate: true };
  }
  if (payment.status !== "PENDING") {
    throw new FlexSettleError("Only a pending payment can be settled");
  }
  const verifiedPesewas = assertPesewas(payment.verifiedPesewas);
  if (verifiedPesewas !== payment.amountPesewas) {
    return { duplicate: false, reject: true, reason: "amount_mismatch" };
  }

  const fees = feesOnPesewas(payment.principalPesewas, {
    platformFeeBps: plan.platformFeeBps,
    adminFeeBps: plan.adminFeeBps,
    processingFeeBps: plan.processingFeeBps,
  });
  if (fees.chargePesewas !== payment.amountPesewas) {
    return { duplicate: false, reject: true, reason: "fee_mismatch" };
  }

  let nextInstallments;
  let status;
  const paidPesewas = plan.paidPesewas + payment.principalPesewas;
  const outstandingPesewas = plan.agreedPesewas - paidPesewas;
  try {
    nextInstallments = applyPrincipalToInstallments(installments, payment.principalPesewas);
    status = planStatusAfterPayment(plan.status, outstandingPesewas);
  } catch (error) {
    if (error instanceof FlexSettleError || error instanceof FlexStatusError) {
      return { duplicate: false, reject: true, reason: error.message };
    }
    throw error;
  }

  const funded = allocateDeposit(
    milestones.map((milestone) => ({ ...milestone })),
    paidPesewas
  ).map((milestone) => {
    const fullyFunded = milestone.fundedPesewas >= milestone.amountPesewas;
    const nextStatus =
      fullyFunded && milestone.status === "AWAITING_FUNDING"
        ? assertTransition(MILESTONE_TRANSITIONS, milestone.status, "SCHEDULED")
        : milestone.status;
    return { ...milestone, status: nextStatus };
  });

  const fundedByBooking = new Map();
  for (const milestone of funded) {
    const current = fundedByBooking.get(milestone.planBookingId) || 0;
    fundedByBooking.set(milestone.planBookingId, current + milestone.fundedPesewas);
  }

  const nextBookings = bookings.map((booking) => {
    const fundedPesewas = fundedByBooking.get(booking.id) || 0;
    const target =
      fundedPesewas <= 0
        ? "UNFUNDED"
        : fundedPesewas >= booking.agreedPesewas
          ? "FULLY_FUNDED"
          : "PARTIALLY_FUNDED";
    const fundingStatus =
      target === booking.fundingStatus
        ? booking.fundingStatus
        : assertTransition(FUNDING_TRANSITIONS, booking.fundingStatus, target);
    return { ...booking, fundedPesewas, fundingStatus };
  });

  const allFunded =
    funded.length > 0 && funded.every((milestone) => milestone.fundedPesewas >= milestone.amountPesewas);
  const deliveryStatus =
    allFunded && plan.deliveryStatus === "AWAITING_FUNDING"
      ? assertTransition(DELIVERY_TRANSITIONS, plan.deliveryStatus, "SCHEDULED")
      : plan.deliveryStatus;

  const before = allocateDeposit(
    milestones.map((milestone) => ({ ...milestone })),
    plan.paidPesewas
  );
  const deltas = funded
    .map((milestone, index) => ({
      milestoneId: milestone.id,
      planBookingId: milestone.planBookingId,
      amountPesewas: milestone.fundedPesewas - before[index].fundedPesewas,
    }))
    .filter((delta) => delta.amountPesewas > 0);

  return {
    duplicate: false,
    reject: false,
    fees,
    installments: nextInstallments,
    milestones: funded,
    bookings: nextBookings,
    deltas,
    paidPesewas,
    outstandingPesewas,
    status,
    deliveryStatus,
  };
}
