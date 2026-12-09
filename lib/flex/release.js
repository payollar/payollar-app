import { assertTransition, INSTALLMENT_TRANSITIONS, MILESTONE_TRANSITIONS } from "./status.js";

/**
 * Take one booking off Flex. Money already collected stays on the plan.
 * The unpaid remainder leaves the schedule so the client can pay it in full.
 */
export function releaseBookingFromPlan({ plan, booking, milestones, installments }) {
  const funded = booking.fundedPesewas || 0;
  const released = booking.agreedPesewas - funded;
  if (released < 0) {
    throw new Error("Funded amount is above the booking value");
  }

  const nextMilestones = milestones.map((milestone) => {
    if (milestone.planBookingId !== booking.id) return milestone;
    const unfunded = milestone.status === "AWAITING_FUNDING" && (milestone.fundedPesewas || 0) < milestone.amountPesewas;
    if (!unfunded) return milestone;
    return {
      ...milestone,
      status: assertTransition(MILESTONE_TRANSITIONS, milestone.status, "CANCELLED"),
      pauseInstructed: false,
    };
  });

  let remaining = released;
  const nextInstallments = [...installments]
    .sort((a, b) => b.sequence - a.sequence)
    .map((installment) => {
      if (remaining <= 0) return installment;
      if (installment.status === "PAID" || installment.status === "CANCELLED" || installment.status === "PROCESSING") {
        return installment;
      }
      const unpaid = installment.amountPesewas - (installment.paidPesewas || 0);
      const cut = Math.min(unpaid, remaining);
      if (cut <= 0) return installment;
      remaining -= cut;
      const amountPesewas = installment.amountPesewas - cut;
      if (amountPesewas === 0) {
        return {
          ...installment,
          amountPesewas,
          status: assertTransition(INSTALLMENT_TRANSITIONS, installment.status, "CANCELLED"),
        };
      }
      if (amountPesewas === installment.paidPesewas) {
        const status = installment.status === "SCHEDULED"
          ? assertTransition(
              INSTALLMENT_TRANSITIONS,
              assertTransition(INSTALLMENT_TRANSITIONS, installment.status, "PARTIALLY_PAID"),
              "PAID"
            )
          : assertTransition(INSTALLMENT_TRANSITIONS, installment.status, "PAID");
        return { ...installment, amountPesewas, status };
      }
      return { ...installment, amountPesewas };
    })
    .sort((a, b) => a.sequence - b.sequence);

  if (remaining !== 0) {
    throw new Error("The unpaid schedule cannot absorb this booking");
  }

  return {
    booking: {
      ...booking,
      agreedPesewas: funded,
      flexEligible: false,
      fullPayRequired: true,
    },
    milestones: nextMilestones,
    installments: nextInstallments,
    plan: {
      ...plan,
      agreedPesewas: plan.agreedPesewas - released,
      outstandingPesewas: plan.outstandingPesewas - released,
      depositPesewas: Math.min(plan.depositPesewas, Math.max(0, plan.agreedPesewas - released)),
    },
    releasedPesewas: released,
  };
}
