import {
  assertTransition,
  DELIVERY_TRANSITIONS,
  INSTALLMENT_TRANSITIONS,
  PLAN_TRANSITIONS,
} from "./status.js";

const AUTHORIZED = new Set(["SCHEDULED", "ACTIVE", "COMPLETED"]);
const CLOSED_PLAN = new Set(["COMPLETED", "CANCELLED", "DISPUTED"]);

function walk(machine, from, steps) {
  let current = from;
  for (const step of steps) {
    if (current === step) continue;
    current = assertTransition(machine, current, step);
  }
  return current;
}

function utcDay(value) {
  const date = new Date(value);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function isPastDue(dueOn, today) {
  if (!dueOn) return false;
  return utcDay(dueOn) < utcDay(today);
}

function overdueInstallmentStatus(status) {
  if (status === "OVERDUE" || status === "PAID" || status === "CANCELLED" || status === "PROCESSING") {
    return status;
  }
  if (status === "SCHEDULED") return walk(INSTALLMENT_TRANSITIONS, status, ["DUE", "OVERDUE"]);
  if (status === "DUE" || status === "FAILED" || status === "PARTIALLY_PAID") {
    return walk(INSTALLMENT_TRANSITIONS, status, ["OVERDUE"]);
  }
  return status;
}

function suspendedPlanStatus(status) {
  if (status === "SUSPENDED" || CLOSED_PLAN.has(status) || status === "PENDING_DEPOSIT" || status === "DRAFT" || status === "PENDING_APPROVAL") {
    return status;
  }
  if (status === "ACTIVE" || status === "PARTIALLY_PAID") {
    return walk(PLAN_TRANSITIONS, status, ["OVERDUE", "SUSPENDED"]);
  }
  if (status === "OVERDUE") return walk(PLAN_TRANSITIONS, status, ["SUSPENDED"]);
  return status;
}

function pausedDeliveryStatus(status, anyAuthorized) {
  if (status === "AWAITING_FUNDING" || status === "COMPLETED" || status === "CANCELLED") return status;
  if (anyAuthorized) {
    if (status === "SCHEDULED" || status === "ACTIVE") {
      return walk(DELIVERY_TRANSITIONS, status, ["PARTIALLY_PAUSED"]);
    }
    if (status === "PAUSED") return walk(DELIVERY_TRANSITIONS, status, ["PARTIALLY_PAUSED"]);
    return status;
  }
  if (status === "SCHEDULED" || status === "ACTIVE") return walk(DELIVERY_TRANSITIONS, status, ["PAUSED"]);
  if (status === "PARTIALLY_PAUSED") return walk(DELIVERY_TRANSITIONS, status, ["PAUSED"]);
  return status;
}

/**
 * Mark a missed installment overdue, suspend collection, and pause only
 * milestones that are still waiting for funding. Authorized work stays authorized.
 * Payollar's pause flag is separate from the partner's confirmation.
 */
export function applyOverdueState(input) {
  const plan = input.plan || input;
  const { installments, milestones, today = new Date() } = input;
  const nextInstallments = installments.map((installment) => {
    const remaining = installment.amountPesewas - (installment.paidPesewas || 0);
    if (remaining <= 0 || !isPastDue(installment.dueOn, today)) return installment;
    return { ...installment, status: overdueInstallmentStatus(installment.status) };
  });
  const hasOverdue = nextInstallments.some((installment) => installment.status === "OVERDUE");

  const nextMilestones = milestones.map((milestone) => {
    const unfunded =
      milestone.status === "AWAITING_FUNDING" &&
      (milestone.fundedPesewas || 0) < milestone.amountPesewas;
    if (!hasOverdue || !unfunded) return milestone;
    return { ...milestone, pauseInstructed: true };
  });

  const anyPaused = nextMilestones.some((milestone) => milestone.pauseInstructed);
  const anyAuthorized = nextMilestones.some((milestone) => AUTHORIZED.has(milestone.status));

  return {
    installments: nextInstallments,
    milestones: nextMilestones,
    status: hasOverdue ? suspendedPlanStatus(plan.status) : plan.status,
    deliveryStatus: anyPaused ? pausedDeliveryStatus(plan.deliveryStatus, anyAuthorized) : plan.deliveryStatus,
    hasOverdue,
  };
}
