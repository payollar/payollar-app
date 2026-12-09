import { db } from "@/lib/prisma";
import { initializeTransactionPesewas } from "@/lib/paystack";
import { feesOnPesewas, PLATFORM_FEE_BPS, PROCESSING_FEE_BPS } from "@/lib/flex/fees";
import { prepareFlexQuote } from "@/lib/flex/quote-request";
import { FlexSettleError, nextFlexCharge } from "@/lib/flex/settle";
import { assertTransition, PLAN_TRANSITIONS } from "@/lib/flex/status";

function utcDate(iso) {
  if (!iso) return null;
  const date = new Date(`${iso}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function feeRates(plan) {
  return {
    platformFeeBps: plan.platformFeeBps,
    adminFeeBps: plan.adminFeeBps,
    processingFeeBps: plan.processingFeeBps,
  };
}

export async function startFlexDeposit({ client, body, idempotencyKey }) {
  if (idempotencyKey) {
    const existing = await db.flexPayment.findUnique({
      where: { idempotencyKey },
      include: { plan: true },
    });
    if (existing?.plan?.clientId === client.id && existing.authorizationUrl) {
      return {
        planId: existing.planId,
        paymentId: existing.id,
        reference: existing.reference.startsWith("pending_") ? null : existing.reference,
        authorizationUrl: existing.authorizationUrl,
        resumed: true,
      };
    }
  }

  const { quote, policy } = await prepareFlexQuote(client, body);
  if (!quote.flex.eligible) {
    throw new FlexSettleError("None of these bookings can use Payollar Flex");
  }

  const depositLine = quote.flex.schedule[0];
  const key = idempotencyKey || crypto.randomUUID();
  const placeholder = `pending_${crypto.randomUUID()}`;

  const plan = await db.$transaction(async (tx) => {
    const created = await tx.flexPaymentPlan.create({
      data: {
        clientId: client.id,
        policyId: policy.id,
        paymentMethod: "FLEX",
        status: "PENDING_DEPOSIT",
        deliveryStatus: "AWAITING_FUNDING",
        clientCategory: quote.clientCategory,
        frequency: quote.frequency,
        currency: quote.currency,
        adminFeeBps: policy.adminFeeBps ?? 0,
        platformFeeBps: PLATFORM_FEE_BPS,
        processingFeeBps: PROCESSING_FEE_BPS,
        agreedPesewas: quote.flex.agreedPesewas,
        depositPesewas: quote.flex.depositPesewas,
        platformFeePesewas: quote.flex.totals.platformFeePesewas,
        processingFeePesewas: quote.flex.totals.processingFeePesewas,
        adminFeePesewas: quote.flex.totals.adminFeePesewas,
        paidPesewas: 0,
        outstandingPesewas: quote.flex.agreedPesewas,
        startsOn: utcDate(quote.startsOn),
        finalSettlementOn: utcDate(quote.flex.finalSettlementOn),
        termsSnapshot: quote,
      },
    });

    const flexBookings = quote.bookings.filter((item) => item.flexEligible);
    const agencyIds = [...new Set(flexBookings.map((item) => item.agencyId).filter(Boolean))];
    const creatorIds = [...new Set(flexBookings.map((item) => item.creatorId).filter(Boolean))];
    const knownAgencies = new Set(
      agencyIds.length
        ? (
            await tx.mediaAgency.findMany({
              where: { id: { in: agencyIds } },
              select: { id: true },
            })
          ).map((agency) => agency.id)
        : []
    );
    const knownCreators = new Set(
      creatorIds.length
        ? (
            await tx.user.findMany({
              where: { id: { in: creatorIds } },
              select: { id: true },
            })
          ).map((user) => user.id)
        : []
    );

    const bookings = [];
    for (const booking of flexBookings) {
      if (!booking.milestones?.length) {
        throw new FlexSettleError("This plan has no delivery schedule");
      }
      const row = await tx.flexPlanBooking.create({
        data: {
          planId: created.id,
          agencyId: knownAgencies.has(booking.agencyId) ? booking.agencyId : null,
          creatorId: knownCreators.has(booking.creatorId) ? booking.creatorId : null,
          mediaType: booking.mediaType,
          title: booking.title,
          agreedPesewas: booking.agreedPesewas,
          upfrontPesewas: booking.requiredDepositPesewas,
          flexEligible: true,
        },
      });
      for (const milestone of booking.milestones) {
        await tx.flexMilestone.create({
          data: {
            planId: created.id,
            planBookingId: row.id,
            sequence: milestone.sequence,
            label: milestone.label,
            amountPesewas: milestone.amountPesewas,
            requiresUpfront: Boolean(milestone.requiresUpfront),
            cannotPause: Boolean(milestone.cannotPause),
            dueOn: utcDate(milestone.dueOn),
            status: "AWAITING_FUNDING",
          },
        });
      }
      await tx.flexApproval.create({
        data: {
          planId: created.id,
          planBookingId: row.id,
          agencyId: row.agencyId,
          creatorId: row.creatorId,
          status: "PENDING",
        },
      });
      bookings.push(row);
    }

    const installments = [];
    for (const line of quote.flex.schedule) {
      installments.push(
        await tx.flexInstallment.create({
          data: {
            planId: created.id,
            sequence: line.sequence,
            kind: line.kind === "DEPOSIT" ? "DEPOSIT" : "INSTALLMENT",
            amountPesewas: line.principalPesewas,
            dueOn: utcDate(line.dueOn) || new Date(),
            status: "SCHEDULED",
          },
        })
      );
    }

    const deposit = installments[0];
    const payment = await tx.flexPayment.create({
      data: {
        planId: created.id,
        installmentId: deposit?.id || null,
        kind: "DEPOSIT",
        status: "PENDING",
        reference: placeholder,
        idempotencyKey: key,
        amountPesewas: depositLine.chargePesewas,
        principalPesewas: depositLine.principalPesewas,
      },
    });

    return { plan: created, payment, bookings };
  });

  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "";
    const initialized = await initializeTransactionPesewas({
      amountPesewas: plan.payment.amountPesewas,
      email: client.email,
      callbackUrl: `${baseUrl}/api/paystack/callback-flex`,
      metadata: {
        purpose: "FLEX_PAYMENT",
        planId: plan.plan.id,
        paymentId: plan.payment.id,
        clientId: client.id,
        kind: "DEPOSIT",
      },
    });
    await db.flexPayment.update({
      where: { id: plan.payment.id },
      data: {
        reference: initialized.reference,
        authorizationUrl: initialized.authorizationUrl,
      },
    });
    return {
      planId: plan.plan.id,
      paymentId: plan.payment.id,
      reference: initialized.reference,
      authorizationUrl: initialized.authorizationUrl,
      depositPesewas: depositLine.principalPesewas,
      chargePesewas: depositLine.chargePesewas,
      fullPay: quote.fullPay,
      resumed: false,
    };
  } catch (error) {
    await db.flexPayment.update({
      where: { id: plan.payment.id },
      data: { status: "FAILED" },
    });
    await db.flexPaymentPlan.update({
      where: { id: plan.plan.id },
      data: { status: assertTransition(PLAN_TRANSITIONS, "PENDING_DEPOSIT", "CANCELLED") },
    });
    throw error;
  }
}

export async function startFlexFollowUp({ client, planId, kind, principalPesewas = null, idempotencyKey }) {
  if (idempotencyKey) {
    const existing = await db.flexPayment.findUnique({ where: { idempotencyKey } });
    if (existing?.authorizationUrl) {
      const plan = await db.flexPaymentPlan.findUnique({ where: { id: existing.planId } });
      if (plan?.clientId === client.id) {
        return {
          planId: existing.planId,
          paymentId: existing.id,
          reference: existing.reference.startsWith("pending_") ? null : existing.reference,
          authorizationUrl: existing.authorizationUrl,
          resumed: true,
        };
      }
    }
  }

  const plan = await db.flexPaymentPlan.findUnique({
    where: { id: planId },
    include: {
      installments: { orderBy: { sequence: "asc" } },
      payments: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!plan || plan.clientId !== client.id) {
    throw new FlexSettleError("Payment plan was not found");
  }
  if (!["PENDING_DEPOSIT", "ACTIVE", "PARTIALLY_PAID", "OVERDUE", "SUSPENDED"].includes(plan.status)) {
    throw new FlexSettleError("This plan cannot take a payment");
  }

  const openPayment = plan.payments.find((payment) => payment.authorizationUrl);
  if (openPayment) {
    return {
      planId: plan.id,
      paymentId: openPayment.id,
      reference: openPayment.reference.startsWith("pending_") ? null : openPayment.reference,
      authorizationUrl: openPayment.authorizationUrl,
      resumed: true,
    };
  }

  const charge = nextFlexCharge({ plan, installments: plan.installments, kind, principalPesewas });
  const fees = feesOnPesewas(charge.principalPesewas, feeRates(plan));
  const key = idempotencyKey || crypto.randomUUID();
  const placeholder = `pending_${crypto.randomUUID()}`;
  const payment = await db.flexPayment.create({
    data: {
      planId: plan.id,
      installmentId: charge.installmentId,
      kind: charge.kind,
      status: "PENDING",
      reference: placeholder,
      idempotencyKey: key,
      amountPesewas: fees.chargePesewas,
      principalPesewas: charge.principalPesewas,
    },
  });

  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "";
    const initialized = await initializeTransactionPesewas({
      amountPesewas: fees.chargePesewas,
      email: client.email,
      callbackUrl: `${baseUrl}/api/paystack/callback-flex`,
      metadata: {
        purpose: "FLEX_PAYMENT",
        planId: plan.id,
        paymentId: payment.id,
        clientId: client.id,
        kind: charge.kind,
      },
    });
    await db.flexPayment.update({
      where: { id: payment.id },
      data: {
        reference: initialized.reference,
        authorizationUrl: initialized.authorizationUrl,
      },
    });
    return {
      planId: plan.id,
      paymentId: payment.id,
      reference: initialized.reference,
      authorizationUrl: initialized.authorizationUrl,
      principalPesewas: charge.principalPesewas,
      chargePesewas: fees.chargePesewas,
      kind: charge.kind,
      resumed: false,
    };
  } catch (error) {
    await db.flexPayment.update({
      where: { id: payment.id },
      data: { status: "FAILED" },
    });
    throw error;
  }
}
