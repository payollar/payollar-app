import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { requireFlexAdmin } from "@/lib/flex/admin-guard";
import { pesewasToGhs } from "@/lib/flex/money";
import { presentInstallment, presentMilestone, presentPlan } from "@/lib/flex/present";

export async function GET(_request, { params }) {
  const admin = await requireFlexAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { planId } = await params;
  const plan = await db.flexPaymentPlan.findUnique({
    where: { id: planId },
    include: {
      client: { select: { id: true, name: true, email: true } },
      installments: { orderBy: { sequence: "asc" } },
      milestones: { orderBy: { sequence: "asc" } },
      bookings: { orderBy: { createdAt: "asc" } },
      ledgerEntries: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!plan) return NextResponse.json({ error: "Payment plan was not found" }, { status: 404 });

  return NextResponse.json({
    ...presentPlan(plan),
    client: plan.client,
    adminFeeBps: plan.adminFeeBps,
    platformFeeBps: plan.platformFeeBps,
    schedule: plan.installments.map(presentInstallment),
    bookings: plan.bookings.map((booking) => ({
      id: booking.id,
      title: booking.title,
      agencyId: booking.agencyId,
      creatorId: booking.creatorId,
      agreedGhs: pesewasToGhs(booking.agreedPesewas),
      fundedGhs: pesewasToGhs(booking.fundedPesewas),
      milestones: plan.milestones.filter((item) => item.planBookingId === booking.id).map(presentMilestone),
    })),
    payments: plan.payments.map((payment) => ({
      id: payment.id,
      kind: payment.kind,
      status: payment.status,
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
}
