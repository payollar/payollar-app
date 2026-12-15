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
  submitted: {
    title: "A client requested Payollar Flex",
    body: "Review the payment plan. The client can pay after you accept it.",
  },
  approved: {
    title: "Your payment plan was accepted",
    body: "You can pay the deposit now.",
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
            agency: {
              select: {
                userId: true,
                email: true,
                agencyName: true,
                user: { select: { id: true, email: true, name: true } },
              },
            },
            creator: { select: { id: true, email: true, name: true } },
          },
        },
      },
    });
    if (!plan) return;
    const copy = COPY[event] || COPY.payment;
    const campaign = plan.bookings.map((booking) => booking.title).filter(Boolean).join(", ") || "A campaign";
    const amount = `GH₵ ${pesewasToGhs(plan.agreedPesewas).toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    const body = event === "submitted"
      ? `${plan.client?.name || "A client"} requested Flex for ${campaign} · ${amount}. ${copy.body}`
      : detail
        ? `${copy.body} ${detail}`
        : copy.body;
    const details = event === "submitted"
      ? [
          { label: "Campaign", value: campaign },
          { label: "Amount", value: amount },
          { label: "Client", value: plan.client?.name || "" },
        ]
      : [];
    const people = [];
    if (audience !== "partner") {
      people.push({ id: plan.client.id, email: plan.client.email, name: plan.client.name });
    }
    if (audience !== "client") {
      const ownerIds = [];
      for (const booking of plan.bookings) {
        if (booking.agency) {
          ownerIds.push(booking.agency.userId);
          people.push({
            id: booking.agency.userId,
            email: booking.agency.email,
            name: booking.agency.agencyName,
          });
          if (booking.agency.user?.email && booking.agency.user.email !== booking.agency.email) {
            people.push({
              id: booking.agency.user.id,
              email: booking.agency.user.email,
              name: booking.agency.user.name || booking.agency.agencyName,
            });
          }
        }
        if (booking.creator?.id) {
          people.push({ id: booking.creator.id, email: booking.creator.email, name: booking.creator.name });
        }
      }
      const owners = [...new Set(ownerIds.filter(Boolean))];
      if (owners.length) {
        const teams = await db.team.findMany({
          where: { ownerUserId: { in: owners }, kind: "MEDIA_AGENCY" },
          include: {
            members: {
              where: { status: "ACTIVE" },
              include: { user: { select: { id: true, email: true, name: true } } },
            },
          },
        });
        for (const team of teams) {
          for (const member of team.members) {
            if (!member.user?.id) continue;
            people.push({ id: member.user.id, email: member.user.email, name: member.user.name });
          }
        }
      }
    }
    const notified = new Set();
    const mailed = new Set();
    for (const person of people) {
      const href = hrefFor(person.id, plan);
      if (person.id && !notified.has(person.id)) {
        notified.add(person.id);
        await notifyUser({ userId: person.id, type: "FLEX", title: copy.title, body, href, meta: { planId, event } });
      }
      const email = person.email ? String(person.email).trim().toLowerCase() : "";
      if (!email || mailed.has(email)) continue;
      mailed.add(email);
      await sendFlexNoticeEmail({
        to: person.email,
        toName: person.name,
        subject: copy.title,
        headline: copy.title,
        intro: body,
        details,
        ctaLabel: event === "submitted" ? "Review the plan" : "Open the plan",
        ctaPath: href,
      });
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
