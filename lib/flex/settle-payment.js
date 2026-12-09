import { db } from "@/lib/prisma";
import { createPaidMediaInvoice } from "@/lib/media-invoice";
import { verifyTransaction } from "@/lib/paystack";
import { pesewasToGhs } from "@/lib/flex/money";
import { buildSettlementResult, FlexSettleError } from "@/lib/flex/settle";

/**
 * Verify a Flex charge with Paystack and apply it once.
 * Callback and webhook both use this. A second call with the same reference
 * does not allocate again.
 */
export async function settleFlexPayment({
  reference,
  paymentId = null,
  verify = verifyTransaction,
  createInvoice = recordFlexInvoice,
} = {}) {
  if (!reference) return { ok: false, error: "Missing payment reference" };

  const verified = await verify(reference);
  if (!verified?.success) {
    return { ok: false, error: verified?.error || "Verification failed" };
  }

  const verifiedPesewas = Number(verified.data?.amount);
  if (!Number.isInteger(verifiedPesewas)) {
    return { ok: false, error: "Paystack amount was missing" };
  }

  const payment = await findPayment(reference, paymentId || verified.metadata?.paymentId);
  if (!payment) return { ok: false, error: "Flex payment was not found" };

  if (payment.reference.startsWith("pending_")) {
    await db.flexPayment.update({
      where: { id: payment.id },
      data: { reference },
    });
    payment.reference = reference;
  }

  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "FlexPaymentPlan" WHERE "id" = ${payment.planId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "FlexPayment" WHERE "id" = ${payment.id} FOR UPDATE`;
      const current = await tx.flexPayment.findUnique({ where: { id: payment.id } });
      if (!current) throw new FlexSettleError("Flex payment was not found");
      if (current.status === "VERIFIED") return { duplicate: true, planId: current.planId };
      if (current.status !== "PENDING") {
        return { rejected: true, reason: "Payment is not pending", planId: current.planId };
      }

      const plan = await tx.flexPaymentPlan.findUnique({
        where: { id: current.planId },
        include: {
          installments: { orderBy: { sequence: "asc" } },
          milestones: { orderBy: { sequence: "asc" } },
          bookings: true,
        },
      });
      if (!plan) throw new FlexSettleError("Flex plan was not found");

      const settlement = buildSettlementResult({
        plan,
        installments: plan.installments,
        milestones: plan.milestones,
        bookings: plan.bookings,
        payment: { ...current, verifiedPesewas },
      });

      if (settlement.reject) {
        await tx.flexPayment.update({
          where: { id: current.id },
          data: { status: "FAILED", verifiedPesewas },
        });
        return { rejected: true, reason: settlement.reason, planId: plan.id };
      }

      for (const installment of settlement.installments) {
        await tx.flexInstallment.update({
          where: { id: installment.id },
          data: { paidPesewas: installment.paidPesewas, status: installment.status },
        });
      }
      for (const milestone of settlement.milestones) {
        await tx.flexMilestone.update({
          where: { id: milestone.id },
          data: { fundedPesewas: milestone.fundedPesewas, status: milestone.status },
        });
      }
      for (const booking of settlement.bookings) {
        await tx.flexPlanBooking.update({
          where: { id: booking.id },
          data: { fundedPesewas: booking.fundedPesewas, fundingStatus: booking.fundingStatus },
        });
      }

      const verifiedAt = new Date();
      await tx.flexPayment.update({
        where: { id: current.id },
        data: { status: "VERIFIED", verifiedPesewas, verifiedAt, reference },
      });

      for (const delta of settlement.deltas) {
        const allocation = await tx.flexAllocation.create({
          data: {
            paymentId: current.id,
            planId: plan.id,
            planBookingId: delta.planBookingId,
            milestoneId: delta.milestoneId,
            bucket: "BOOKING",
            amountPesewas: delta.amountPesewas,
          },
        });
        await tx.flexLedgerEntry.create({
          data: {
            planId: plan.id,
            paymentId: current.id,
            allocationId: allocation.id,
            type: "ALLOCATION",
            amountPesewas: delta.amountPesewas,
            currency: plan.currency,
            memo: "Booking funding",
          },
        });
      }

      await writeFeeAllocation(tx, plan, current.id, "PLATFORM_FEE", settlement.fees.platformFeePesewas);
      await writeFeeAllocation(tx, plan, current.id, "ADMIN_FEE", settlement.fees.adminFeePesewas);
      await writeFeeAllocation(tx, plan, current.id, "PROCESSING_FEE", settlement.fees.processingFeePesewas);
      await tx.flexLedgerEntry.create({
        data: {
          planId: plan.id,
          paymentId: current.id,
          type: "PAYMENT_RECEIVED",
          amountPesewas: current.principalPesewas,
          currency: plan.currency,
          memo: current.kind,
        },
      });

      await tx.flexPaymentPlan.update({
        where: { id: plan.id },
        data: {
          paidPesewas: settlement.paidPesewas,
          outstandingPesewas: settlement.outstandingPesewas,
          status: settlement.status,
          deliveryStatus: settlement.deliveryStatus,
        },
      });

      return {
        duplicate: false,
        planId: plan.id,
        clientId: plan.clientId,
        currency: plan.currency,
        kind: current.kind,
        principalPesewas: current.principalPesewas,
        chargePesewas: current.amountPesewas,
        fees: settlement.fees,
        deltas: settlement.deltas,
        bookings: settlement.bookings,
        paidPesewas: settlement.paidPesewas,
        outstandingPesewas: settlement.outstandingPesewas,
        status: settlement.status,
        deliveryStatus: settlement.deliveryStatus,
      };
    });

    if (result.duplicate) {
      await ensureInvoice(payment.id, reference, createInvoice);
      return { ok: true, duplicate: true, planId: result.planId };
    }
    if (result.rejected) {
      const { notifyFlexSettlement } = await import("@/lib/flex/notify");
      await notifyFlexSettlement({ ok: false, planId: result.planId, reason: result.reason });
      return { ok: false, error: result.reason, planId: result.planId };
    }

    try {
      await createInvoice({ ...result, reference });
    } catch (error) {
      console.error("Flex receipt was not created:", error);
    }

    const { notifyFlexSettlement } = await import("@/lib/flex/notify");
    await notifyFlexSettlement({ ...result, ok: true });

    return {
      ok: true,
      duplicate: false,
      planId: result.planId,
      status: result.status,
      deliveryStatus: result.deliveryStatus,
      paidPesewas: result.paidPesewas,
      outstandingPesewas: result.outstandingPesewas,
    };
  } catch (error) {
    console.error("Flex settlement error:", error);
    return { ok: false, error: error.message || "Settlement failed" };
  }
}

async function findPayment(reference, paymentId) {
  if (reference) {
    const byReference = await db.flexPayment.findUnique({ where: { reference } });
    if (byReference) return byReference;
  }
  if (!paymentId) return null;
  return db.flexPayment.findUnique({ where: { id: String(paymentId) } });
}

async function writeFeeAllocation(tx, plan, paymentId, bucket, amountPesewas) {
  if (!amountPesewas) return;
  const allocation = await tx.flexAllocation.create({
    data: {
      paymentId,
      planId: plan.id,
      bucket,
      amountPesewas,
    },
  });
  await tx.flexLedgerEntry.create({
    data: {
      planId: plan.id,
      paymentId,
      allocationId: allocation.id,
      type: "FEE",
      amountPesewas,
      currency: plan.currency,
      memo: bucket,
    },
  });
}

async function ensureInvoice(paymentId, reference, createInvoice) {
  const existing = await db.mediaInvoice.findUnique({ where: { paymentReference: reference } });
  if (existing) return existing;
  const payment = await db.flexPayment.findUnique({
    where: { id: paymentId },
    include: { plan: { include: { bookings: true } } },
  });
  if (!payment || payment.status !== "VERIFIED") return null;
  const allocations = await db.flexAllocation.findMany({ where: { paymentId } });
  const fee = (bucket) => allocations.find((row) => row.bucket === bucket)?.amountPesewas || 0;
  return createInvoice({
    reference,
    planId: payment.planId,
    clientId: payment.plan.clientId,
    currency: payment.plan.currency,
    kind: payment.kind,
    principalPesewas: payment.principalPesewas,
    chargePesewas: payment.verifiedPesewas,
    bookings: payment.plan.bookings,
    fees: {
      platformFeePesewas: fee("PLATFORM_FEE"),
      adminFeePesewas: fee("ADMIN_FEE"),
      processingFeePesewas: fee("PROCESSING_FEE"),
    },
    deltas: allocations
      .filter((row) => row.bucket === "BOOKING")
      .map((row) => ({
        planBookingId: row.planBookingId,
        amountPesewas: row.amountPesewas,
      })),
  });
}

export async function recordFlexInvoice(result) {
  const existing = await db.mediaInvoice.findUnique({
    where: { paymentReference: result.reference },
  });
  if (existing) return existing;

  const account = await db.user.findUnique({
    where: { id: result.clientId },
    select: { name: true, email: true },
  });
  const bookingById = new Map((result.bookings || []).map((booking) => [booking.id, booking]));
  const lineItems = (result.deltas || []).map((delta) => {
    const booking = bookingById.get(delta.planBookingId);
    const cedis = pesewasToGhs(delta.amountPesewas);
    return {
      description: `${booking?.title || "Campaign"} · Payollar Flex`,
      quantity: 1,
      unitAmount: cedis,
      total: cedis,
      agencyId: booking?.agencyId || null,
    };
  });

  return createPaidMediaInvoice({
    paymentReference: result.reference,
    clientId: result.clientId,
    clientName: account?.name || "",
    clientEmail: account?.email || "",
    amount: pesewasToGhs(result.chargePesewas),
    currency: result.currency || "GHS",
    source: "FLEX",
    title: `Payollar Flex ${String(result.kind || "payment").toLowerCase()}`,
    lineItems,
    platformFee: pesewasToGhs(result.fees?.platformFeePesewas || 0),
    processingFee: pesewasToGhs(result.fees?.processingFeePesewas || 0),
    notes: "Receipt for the amount collected. Unpaid installments are not included.",
  });
}
