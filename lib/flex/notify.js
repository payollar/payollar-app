import { db } from "@/lib/prisma";
import { notifyUser } from "@/lib/notifications";
import { sendFlexNoticeEmail } from "@/lib/email";
import { pesewasToGhs } from "@/lib/flex/money";

const COPY = {
  deposit: {
    title: "Flex deposit received",
    body: "The deposit is in. Only the weeks it covers are authorized.",
  },
  payment: {
    title: "Flex payment received",
    body: "A payment cleared on this plan.",
  },
  completed: {
    title: "Flex plan paid",
    body: "The campaign balance is cleared.",
  },
  failed: {
    title: "Flex payment was not collected",
    body: "The charge did not clear. The plan balance is unchanged.",
  },
  overdue: {
    title: "Flex installment is overdue",
    body: "Collection is paused. Weeks that were not yet funded are on hold. Work already authorized stays authorized.",
  },
  reminder: {
    title: "Flex installment coming up",
    body: "A payment on this plan is coming due.",
  },
  counter: {
    title: "A station sent Flex terms",
    body: "Review the counter-offer before the deposit.",
  },
  declined: {
    title: "A booking left Payollar Flex",
    body: "The unpaid part of this booking is ready to pay in full.",
  },
};

function hrefFor(userId, plan) {
  if (userId === plan.clientId) return `/client/financing/${plan.id}`;
  if (plan.bookings?.some((booking) => booking.creatorId === userId)) return `/creator/flex`;
  return `/media-agency/flex`;
}

export async function notifyFlexAudience({ planId, event, audience = "all", detail = "" }) {
  try {
    const plan = await db.flexPaymentPlan.findUnique({
      where: { id: planId },
      include: {
        client: { select: { id: true, email: true, name: true } },
        bookings: {
          include: {
            agency: { select: { userId: true, email: true, agencyName: true } },
            creator: { select: { id: true, email: true, name: true } },
          },
        },
      },
    });
    if (!plan) return;
    const copy = COPY[event] || COPY.payment;
    const body = detail ? `${copy.body} ${detail}` : copy.body;
    const people = [];
    if (audience !== "partner") {
      people.push({ id: plan.client.id, email: plan.client.email, name: plan.client.name });
    }
    if (audience !== "client") {
      for (const booking of plan.bookings) {
        if (booking.agency?.userId) {
          people.push({
            id: booking.agency.userId,
            email: booking.agency.email,
            name: booking.agency.agencyName,
          });
        }
        if (booking.creator?.id) {
          people.push({ id: booking.creator.id, email: booking.creator.email, name: booking.creator.name });
        }
      }
    }
    const seen = new Set();
    for (const person of people) {
      if (!person.id || seen.has(person.id)) continue;
      seen.add(person.id);
      const href = hrefFor(person.id, plan);
      await notifyUser({ userId: person.id, type: "FLEX", title: copy.title, body, href, meta: { planId, event } });
      if (person.email) {
        await sendFlexNoticeEmail({
          to: person.email,
          toName: person.name,
          subject: copy.title,
          headline: copy.title,
          intro: body,
          ctaLabel: "Open the plan",
          ctaPath: href,
        });
      }
    }
  } catch (error) {
    console.error("Flex notice failed:", error);
  }
}

export async function notifyFlexSettlement(result) {
  if (!result?.planId || result.duplicate) return;
  if (result.rejected || result.ok === false) {
    await notifyFlexAudience({
      planId: result.planId,
      event: "failed",
      audience: "client",
      detail: result.reason || result.error || "",
    });
    return;
  }
  const event = result.status === "COMPLETED" ? "completed" : result.kind === "DEPOSIT" ? "deposit" : "payment";
  const amount = Number.isInteger(result.principalPesewas)
    ? `GH₵ ${pesewasToGhs(result.principalPesewas).toLocaleString("en-GH")}`
    : "";
  await notifyFlexAudience({ planId: result.planId, event, audience: event === "deposit" ? "all" : "client", detail: amount });
}
