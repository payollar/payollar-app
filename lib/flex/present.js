import { pesewasToGhs } from "@/lib/flex/money";

const OPEN_INSTALLMENT = new Set(["PAID", "CANCELLED"]);

export function presentPlan(plan) {
  const installments = [...(plan.installments || [])].sort((a, b) => a.sequence - b.sequence);
  const next = installments.find((installment) => !OPEN_INSTALLMENT.has(installment.status));
  const now = Date.now();
  const scheduledToDatePesewas = installments
    .filter((installment) => installment.dueOn && new Date(installment.dueOn).getTime() <= now)
    .reduce((sum, installment) => sum + installment.amountPesewas, 0);
  const milestones = plan.milestones || [];
  const authorizedCount = milestones.filter((milestone) =>
    ["SCHEDULED", "ACTIVE", "COMPLETED"].includes(milestone.status)
  ).length;
  const completedCount = milestones.filter((milestone) => milestone.status === "COMPLETED").length;
  const agreed = plan.agreedPesewas || 0;

  return {
    id: plan.id,
    title: plan.bookings?.[0]?.title || "Campaign",
    bookingCount: plan.bookings?.length || 0,
    status: plan.status,
    deliveryStatus: plan.deliveryStatus,
    frequency: plan.frequency,
    currency: plan.currency,
    agreedGhs: pesewasToGhs(agreed),
    paidGhs: pesewasToGhs(plan.paidPesewas || 0),
    outstandingGhs: pesewasToGhs(plan.outstandingPesewas || 0),
    paidPercent: agreed > 0 ? Math.round(((plan.paidPesewas || 0) * 100) / agreed) : 0,
    scheduledToDateGhs: pesewasToGhs(scheduledToDatePesewas),
    startsOn: plan.startsOn,
    finalSettlementOn: plan.finalSettlementOn,
    nextInstallmentGhs: next ? pesewasToGhs(next.amountPesewas - next.paidPesewas) : null,
    nextDueOn: next?.dueOn || null,
    milestoneCount: milestones.length,
    authorizedCount,
    completedCount,
    createdAt: plan.createdAt,
  };
}

export function presentInstallment(installment) {
  return {
    id: installment.id,
    sequence: installment.sequence,
    kind: installment.kind,
    status: installment.status,
    dueOn: installment.dueOn,
    amountGhs: pesewasToGhs(installment.amountPesewas),
    paidGhs: pesewasToGhs(installment.paidPesewas || 0),
    remainingGhs: pesewasToGhs(installment.amountPesewas - (installment.paidPesewas || 0)),
  };
}

export function presentMilestone(milestone) {
  return {
    id: milestone.id,
    sequence: milestone.sequence,
    label: milestone.label,
    status: milestone.status,
    dueOn: milestone.dueOn,
    amountGhs: pesewasToGhs(milestone.amountPesewas),
    fundedGhs: pesewasToGhs(milestone.fundedPesewas || 0),
    fundingStatus:
      (milestone.fundedPesewas || 0) <= 0
        ? "UNFUNDED"
        : milestone.fundedPesewas >= milestone.amountPesewas
          ? "FULLY_FUNDED"
          : "PARTIALLY_FUNDED",
    pauseInstructed: Boolean(milestone.pauseInstructed),
    partnerPausedAck: Boolean(milestone.partnerPausedAck),
  };
}
