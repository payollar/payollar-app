import { db } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import { buildMediaCheckoutFees } from "@/lib/media-fees";
import { eventsBasePath, formatGhs } from "@/lib/events";
import { NOTIFICATION_TYPES, notifyUser } from "@/lib/notifications";

/**
 * Marks a sponsor's event-order payment as received and held by Payollar.
 * Used by both the redirect callback and the Paystack webhook, so it is safe to call more than once.
 *
 * Returns { ok, status, error, partnership }:
 *   status "paid" | "already_paid" when ok
 *   error "verification_failed" | "order_not_found" | "order_closed" | "amount_mismatch" otherwise
 */
export async function settleEventOrderPayment(reference) {
  if (!reference) return { ok: false, error: "verification_failed" };

  const result = await verifyTransaction(reference);
  if (!result.success) return { ok: false, error: "verification_failed" };

  const partnership = await db.eventPartnership.findUnique({
    where: { id: String(result.metadata?.partnershipId || "") },
    include: {
      event: { select: { id: true, slug: true, title: true, organizer: { select: { id: true, role: true } } } },
      partner: { select: { id: true, role: true } },
    },
  });
  if (!partnership) return { ok: false, error: "order_not_found" };
  if (partnership.paidAt) return { ok: true, status: "already_paid", partnership };
  if (partnership.status !== "AGREED") return { ok: false, error: "order_closed", partnership };

  // Check the amount Paystack actually collected, not what we asked for.
  const expected = buildMediaCheckoutFees(partnership.cashAmount);
  const paid = Math.round(Number(result.data?.amount) || 0) / 100;
  if (Math.abs(paid - expected.charge) > 0.01 || (result.data?.currency || "GHS") !== "GHS") {
    console.error("Event order payment mismatch", { partnershipId: partnership.id, paid, expected: expected.charge, reference });
    return { ok: false, error: "amount_mismatch", partnership };
  }

  // Conditional update: if the callback and webhook race, only one of them records the payment.
  const updated = await db.eventPartnership.updateMany({
    where: { id: partnership.id, paidAt: null },
    data: {
      paidAt: new Date(result.data?.paid_at || Date.now()),
      paystackReference: reference,
      platformFee: expected.platformFee,
      processingFee: expected.processingFee,
    },
  });
  if (updated.count === 0) return { ok: true, status: "already_paid", partnership };

  const organizerPath = `${eventsBasePath(partnership.event.organizer.role) || "/events"}/orders/${partnership.id}`;
  const partnerPath = `${eventsBasePath(partnership.partner.role) || "/events"}/orders/${partnership.id}`;
  await Promise.all([
    notifyUser({
      userId: partnership.event.organizer.id,
      type: NOTIFICATION_TYPES.EVENT_ORDER,
      title: "Sponsor payment received",
      body: `${formatGhs(partnership.cashAmount)} for ${partnership.event.title} is held by Payollar. It is released to you once the order is complete.`,
      href: organizerPath,
    }),
    notifyUser({
      userId: partnership.partner.id,
      type: NOTIFICATION_TYPES.EVENT_ORDER,
      title: "Payment received",
      body: `Your payment for ${partnership.event.title} is held by Payollar until the order is complete.`,
      href: partnerPath,
    }),
  ]);

  return { ok: true, status: "paid", partnership };
}
