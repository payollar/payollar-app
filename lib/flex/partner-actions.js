import { db } from "@/lib/prisma";
import { planStatusAfterApprovals } from "@/lib/flex/approval";
import { feesOnPesewas, sumFees } from "@/lib/flex/fees";
import { pesewasToGhs } from "@/lib/flex/money";
import { scheduleForCounter, normalizeCounter } from "@/lib/flex/counter";
import { releaseBookingFromPlan } from "@/lib/flex/release";
import { formatUtcDate } from "@/lib/flex/schedule";
import { notifyFlexAudience } from "@/lib/flex/notify";
import { assertTransition, PLAN_TRANSITIONS } from "@/lib/flex/status";

async function syncPlanApprovalStatus(planId) {
  const plan = await db.flexPaymentPlan.findUnique({
    where: { id: planId },
    include: { bookings: { include: { approvals: true } } },
  });
  if (!plan) return plan;
  const next = planStatusAfterApprovals(plan);
  if (next === plan.status) return plan;
  await db.flexPaymentPlan.update({
    where: { id: planId },
    data: { status: assertTransition(PLAN_TRANSITIONS, plan.status, next) },
  });
  if (next === "PENDING_DEPOSIT") {
    await notifyFlexAudience({ planId, event: "approved", audience: "client" });
  }
  return { ...plan, status: next };
}

function partnerWhere(partner) {
  const or = [];
  if (partner.agencyId) or.push({ agencyId: partner.agencyId });
  if (partner.creatorId) or.push({ creatorId: partner.creatorId });
  return or;
}

async function loadBooking(partner, planId, bookingId) {
  const or = partnerWhere(partner);
  if (or.length === 0) return null;
  return db.flexPlanBooking.findFirst({
    where: { id: bookingId, planId, OR: or },
    include: {
      approvals: { orderBy: { createdAt: "desc" } },
      plan: {
        include: {
          installments: { orderBy: { sequence: "asc" } },
          milestones: true,
          bookings: true,
          payments: { where: { status: "PENDING" }, select: { id: true } },
        },
      },
    },
  });
}

export async function decidePartnerBooking({ partner, planId, bookingId, action, proposal }) {
  const booking = await loadBooking(partner, planId, bookingId);
  if (!booking) {
    const error = new Error("This booking is not on your account");
    error.status = 404;
    throw error;
  }

  if (action === "ACK_PAUSE") {
    await db.flexMilestone.updateMany({
      where: { planBookingId: booking.id, pauseInstructed: true },
      data: { partnerPausedAck: true },
    });
    return { ok: true, action };
  }

  const approval = booking.approvals[0];
  if (action === "ACCEPT") {
    if (!approval) throw new Error("This booking has no approval to accept");
    await db.flexApproval.update({
      where: { id: approval.id },
      data: { status: "ACCEPTED", proposedSnapshot: null, respondedAt: new Date() },
    });
    await db.flexAuditLog.create({
      data: {
        planId,
        actorId: partner.userId,
        action: "PARTNER_ACCEPTED",
        meta: { bookingId },
      },
    });
    const updated = await syncPlanApprovalStatus(planId);
    return { ok: true, action, planStatus: updated?.status || booking.plan.status };
  }

  if (action === "NEGOTIATE") {
    const snapshot = normalizeCounter(proposal || {});
    if (!approval) throw new Error("This booking has no approval to negotiate");
    if (approval.status === "DECLINED" || approval.status === "ACCEPTED") {
      throw new Error("This booking is already closed");
    }
    await db.flexApproval.update({
      where: { id: approval.id },
      data: { status: "NEGOTIATING", proposedSnapshot: snapshot, respondedAt: new Date() },
    });
    await notifyFlexAudience({
      planId,
      event: "counter",
      audience: "client",
      detail: booking.title,
    });
    return { ok: true, action, snapshot };
  }

  if (action === "DECLINE") {
    if (booking.plan.paidPesewas > 0 && booking.plan.payments.length > 0) {
      throw new Error("A payment is open on this plan. Wait until it clears before declining");
    }
    const released = releaseBookingFromPlan({
      plan: booking.plan,
      booking,
      milestones: booking.plan.milestones,
      installments: booking.plan.installments,
    });
    await db.$transaction(async (tx) => {
      if (booking.plan.paidPesewas === 0) {
        await tx.flexPayment.updateMany({
          where: { planId, status: "PENDING" },
          data: { status: "FAILED" },
        });
      }
      await tx.flexPlanBooking.update({
        where: { id: booking.id },
        data: {
          agreedPesewas: released.booking.agreedPesewas,
          flexEligible: false,
          fullPayRequired: true,
        },
      });
      for (const milestone of released.milestones) {
        if (milestone.planBookingId !== booking.id) continue;
        await tx.flexMilestone.update({
          where: { id: milestone.id },
          data: { status: milestone.status, pauseInstructed: milestone.pauseInstructed },
        });
      }
      for (const installment of released.installments) {
        await tx.flexInstallment.update({
          where: { id: installment.id },
          data: { amountPesewas: installment.amountPesewas, status: installment.status },
        });
      }
      await tx.flexPaymentPlan.update({
        where: { id: planId },
        data: {
          agreedPesewas: released.plan.agreedPesewas,
          outstandingPesewas: released.plan.outstandingPesewas,
          depositPesewas: released.plan.depositPesewas,
        },
      });
      if (approval) {
        await tx.flexApproval.update({
          where: { id: approval.id },
          data: { status: "DECLINED", respondedAt: new Date() },
        });
      }
      await tx.flexAuditLog.create({
        data: {
          planId,
          actorId: partner.userId,
          action: "PARTNER_DECLINED",
          meta: { bookingId, releasedPesewas: released.releasedPesewas },
        },
      });
    });
    await notifyFlexAudience({
      planId,
      event: "declined",
      audience: "client",
      detail: `${booking.title} · GH₵ ${pesewasToGhs(released.releasedPesewas).toLocaleString("en-GH")} to pay in full`,
    });
    await syncPlanApprovalStatus(planId);
    return { ok: true, action, releasedPesewas: released.releasedPesewas };
  }

  throw new Error("Choose accept, negotiate, or decline");
}

export async function respondToCounter({ clientId, planId, approvalId, action }) {
  const approval = await db.flexApproval.findFirst({
    where: { id: approvalId, planId, status: "NEGOTIATING", plan: { clientId } },
    include: {
      plan: {
        include: {
          bookings: true,
          milestones: true,
          installments: true,
          payments: { where: { status: { in: ["PENDING", "VERIFIED"] } }, select: { id: true, status: true } },
        },
      },
    },
  });
  if (!approval?.proposedSnapshot) {
    const error = new Error("There is no counter-offer on this plan");
    error.status = 404;
    throw error;
  }

  if (action === "DECLINE") {
    await db.flexApproval.update({
      where: { id: approval.id },
      data: { status: "PENDING", proposedSnapshot: null, respondedAt: new Date() },
    });
    return { ok: true, action };
  }

  if (action !== "ACCEPT") throw new Error("Accept or decline the counter-offer");

  const plan = approval.plan;
  if (plan.paidPesewas > 0 || plan.payments.length > 0) {
    throw new Error("This counter can be accepted only before a payment starts");
  }
  const openBookings = plan.bookings.filter((item) => item.flexEligible && !item.fullPayRequired);
  if (openBookings.length !== 1 || openBookings[0].id !== approval.planBookingId) {
    throw new Error("This counter can be accepted only when the plan has one Flex booking");
  }

  const booking = openBookings[0];
  const weeks = plan.milestones.filter((item) => item.planBookingId === booking.id).length || 1;
  const snapshot = approval.proposedSnapshot;
  const next = scheduleForCounter({
    agreedPesewas: booking.agreedPesewas,
    currentDepositPesewas: plan.depositPesewas,
    depositBps: snapshot.depositBps,
    frequency: snapshot.frequency,
    startsOn: plan.startsOn ? formatUtcDate(new Date(plan.startsOn)) : null,
    weeks,
  });
  const fees = sumFees(next.schedule.map((line) => feesOnPesewas(line.principalPesewas, {
    platformFeeBps: plan.platformFeeBps,
    adminFeeBps: plan.adminFeeBps,
    processingFeeBps: plan.processingFeeBps,
  })));

  await db.$transaction(async (tx) => {
    await tx.flexInstallment.deleteMany({ where: { planId } });
    for (const line of next.schedule) {
      await tx.flexInstallment.create({
        data: {
          planId,
          sequence: line.sequence,
          kind: line.kind === "DEPOSIT" ? "DEPOSIT" : "INSTALLMENT",
          amountPesewas: line.principalPesewas,
          dueOn: line.dueOn ? new Date(`${line.dueOn}T12:00:00.000Z`) : new Date(),
          status: "SCHEDULED",
        },
      });
    }
    const terms = plan.termsSnapshot && typeof plan.termsSnapshot === "object" ? plan.termsSnapshot : {};
    await tx.flexPaymentPlan.update({
      where: { id: planId },
      data: {
        frequency: next.frequency,
        depositPesewas: next.depositPesewas,
        platformFeePesewas: fees.platformFeePesewas,
        processingFeePesewas: fees.processingFeePesewas,
        adminFeePesewas: fees.adminFeePesewas,
        termsSnapshot: { ...terms, acceptedCounter: snapshot },
      },
    });
    await tx.flexPlanBooking.update({
      where: { id: booking.id },
      data: { upfrontPesewas: next.depositPesewas },
    });
    await tx.flexApproval.update({
      where: { id: approval.id },
      data: { status: "ACCEPTED", respondedAt: new Date() },
    });
    await tx.flexAuditLog.create({
      data: {
        planId,
        actorId: clientId,
        action: "CLIENT_ACCEPTED_COUNTER",
        meta: snapshot,
      },
    });
  });

  const updated = await syncPlanApprovalStatus(planId);
  return { ok: true, action, depositPesewas: next.depositPesewas, planStatus: updated?.status };
}
