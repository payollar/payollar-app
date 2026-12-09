import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { pesewasToGhs } from "@/lib/flex/money";
import { presentInstallment, presentMilestone, presentPlan } from "@/lib/flex/present";

export async function GET(_request, { params }) {
  try {
    const headersList = await headers();
    const session = await betterAuth.api.getSession({ headers: headersList });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { planId } = await params;
    const plan = await db.flexPaymentPlan.findFirst({
      where: { id: planId, clientId: session.user.id },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        milestones: { orderBy: [{ dueOn: "asc" }, { sequence: "asc" }] },
        bookings: { orderBy: { createdAt: "asc" }, include: { approvals: { orderBy: { createdAt: "desc" }, take: 1 } } },
        ledgerEntries: { orderBy: { createdAt: "asc" } },
        payments: { where: { status: "VERIFIED" }, orderBy: { verifiedAt: "asc" } },
      },
    });
    if (!plan) {
      return NextResponse.json({ error: "Payment plan was not found" }, { status: 404 });
    }

    const milestonesByBooking = new Map();
    for (const milestone of plan.milestones) {
      const list = milestonesByBooking.get(milestone.planBookingId) || [];
      list.push(presentMilestone(milestone));
      milestonesByBooking.set(milestone.planBookingId, list);
    }

    return NextResponse.json({
      ...presentPlan(plan),
      schedule: plan.installments.map(presentInstallment),
      bookings: plan.bookings.map((booking) => ({
        id: booking.id,
        title: booking.title,
        mediaType: booking.mediaType,
        agreedGhs: pesewasToGhs(booking.agreedPesewas),
        fundedGhs: pesewasToGhs(booking.fundedPesewas),
        fundingStatus: booking.fundingStatus,
        fullPayRequired: booking.fullPayRequired,
        remainderGhs: pesewasToGhs(booking.agreedPesewas - booking.fundedPesewas),
        approval: booking.approvals[0]
          ? {
              id: booking.approvals[0].id,
              status: booking.approvals[0].status,
              depositPercent: booking.approvals[0].proposedSnapshot?.depositBps
                ? booking.approvals[0].proposedSnapshot.depositBps / 100
                : null,
              frequency: booking.approvals[0].proposedSnapshot?.frequency || null,
              note: booking.approvals[0].proposedSnapshot?.note || "",
            }
          : null,
        milestones: milestonesByBooking.get(booking.id) || [],
      })),
      payments: plan.payments.map((payment) => ({
        id: payment.id,
        kind: payment.kind,
        principalGhs: pesewasToGhs(payment.principalPesewas),
        chargeGhs: pesewasToGhs(payment.verifiedPesewas || payment.amountPesewas),
        verifiedAt: payment.verifiedAt,
      })),
      ledger: plan.ledgerEntries.map((entry) => ({
        id: entry.id,
        type: entry.type,
        memo: entry.memo,
        amountGhs: pesewasToGhs(entry.amountPesewas),
        createdAt: entry.createdAt,
      })),
    });
  } catch (error) {
    console.error("Flex plan error:", error);
    return NextResponse.json({ error: "Could not load the payment plan" }, { status: 500 });
  }
}
