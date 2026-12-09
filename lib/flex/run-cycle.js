import { db } from "@/lib/prisma";
import { applyOverdueState } from "@/lib/flex/overdue";
import { selectReminders } from "@/lib/flex/reminders";
import { notifyFlexAudience } from "@/lib/flex/notify";

const OPEN_INSTALLMENT = ["SCHEDULED", "DUE", "PARTIALLY_PAID", "FAILED", "OVERDUE"];

/**
 * Daily Flex pass: pause overdue plans, then send each due reminder once.
 */
export async function runFlexCycle({ today = new Date(), limit = 200 } = {}) {
  const horizon = new Date(today);
  horizon.setUTCDate(horizon.getUTCDate() + 8);
  const rows = await db.flexInstallment.findMany({
    where: {
      status: { in: OPEN_INSTALLMENT },
      dueOn: { lte: horizon },
    },
    select: { planId: true },
    take: limit,
    orderBy: { dueOn: "asc" },
  });
  const planIds = [...new Set(rows.map((row) => row.planId))];
  const policy = await db.flexPolicy.findUnique({ where: { key: "default" } });
  const reminderDays = policy?.reminderDays?.length ? policy.reminderDays : [7, 3, 1, 0];

  let paused = 0;
  let reminded = 0;

  for (const planId of planIds) {
    const plan = await db.flexPaymentPlan.findUnique({
      where: { id: planId },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        milestones: true,
      },
    });
    if (!plan) continue;

    const next = applyOverdueState({
      plan,
      installments: plan.installments,
      milestones: plan.milestones,
      today,
    });
    const installmentChanges = next.installments.filter((item, index) => item.status !== plan.installments[index].status);
    const milestoneChanges = next.milestones.filter((item) => {
      const prior = plan.milestones.find((row) => row.id === item.id);
      return prior && item.pauseInstructed !== prior.pauseInstructed;
    });
    const planChanged = next.status !== plan.status || next.deliveryStatus !== plan.deliveryStatus;
    if (installmentChanges.length || milestoneChanges.length || planChanged) {
      await db.$transaction(async (tx) => {
        for (const installment of installmentChanges) {
          await tx.flexInstallment.update({
            where: { id: installment.id },
            data: { status: installment.status },
          });
        }
        for (const milestone of milestoneChanges) {
          await tx.flexMilestone.update({
            where: { id: milestone.id },
            data: { pauseInstructed: true },
          });
        }
        if (planChanged) {
          await tx.flexPaymentPlan.update({
            where: { id: plan.id },
            data: { status: next.status, deliveryStatus: next.deliveryStatus },
          });
        }
        await tx.flexAuditLog.create({
          data: {
            planId: plan.id,
            action: "OVERDUE_PAUSE",
            meta: {
              status: next.status,
              deliveryStatus: next.deliveryStatus,
              installments: installmentChanges.map((item) => item.id),
            },
          },
        });
      });
      paused += 1;
      await notifyFlexAudience({ planId: plan.id, event: "overdue" });
    }

    const reminders = selectReminders(
      next.installments.map((item) => ({ ...item, planId: plan.id })),
      today,
      reminderDays
    );
    for (const reminder of reminders) {
      try {
        await db.flexReminder.create({
          data: { installmentId: reminder.installmentId, kind: reminder.kind },
        });
      } catch (error) {
        if (error?.code === "P2002") continue;
        throw error;
      }
      const when = reminder.daysBefore === 0 ? "due today" : `due in ${reminder.daysBefore} day${reminder.daysBefore === 1 ? "" : "s"}`;
      await notifyFlexAudience({
        planId: plan.id,
        event: "reminder",
        audience: "client",
        detail: when,
      });
      reminded += 1;
    }
  }

  return { plans: planIds.length, paused, reminded };
}
