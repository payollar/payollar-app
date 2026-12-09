import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { requireFlexAdmin } from "@/lib/flex/admin-guard";
import { pesewasToGhs } from "@/lib/flex/money";
import { presentInstallment, presentPlan } from "@/lib/flex/present";

const STATUSES = ["DRAFT", "PENDING_APPROVAL", "PENDING_DEPOSIT", "ACTIVE", "PARTIALLY_PAID", "OVERDUE", "SUSPENDED", "COMPLETED", "CANCELLED", "DISPUTED"];

export async function GET(request) {
  const admin = await requireFlexAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const clientId = searchParams.get("clientId") || undefined;
  const agencyId = searchParams.get("agencyId") || undefined;
  const creatorId = searchParams.get("creatorId") || undefined;
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const overdue = searchParams.get("overdue") === "1";

  const plans = await db.flexPaymentPlan.findMany({
    where: {
      clientId,
      status: status && STATUSES.includes(status) ? status : undefined,
      createdAt: from || to ? {
        gte: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
        lte: to ? new Date(`${to}T23:59:59.999Z`) : undefined,
      } : undefined,
      bookings: agencyId || creatorId ? { some: { agencyId, creatorId } } : undefined,
      installments: overdue ? { some: { status: "OVERDUE" } } : undefined,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      client: { select: { id: true, name: true, email: true } },
      installments: { orderBy: { sequence: "asc" } },
      bookings: { select: { id: true, title: true, agencyId: true, creatorId: true, agreedPesewas: true, fundedPesewas: true } },
    },
  });

  return NextResponse.json({
    plans: plans.map((plan) => ({
      ...presentPlan(plan),
      client: plan.client,
      overdueInstallments: plan.installments.filter((item) => item.status === "OVERDUE").map(presentInstallment),
      partners: plan.bookings.map((booking) => ({
        id: booking.id,
        title: booking.title,
        agencyId: booking.agencyId,
        creatorId: booking.creatorId,
        agreedGhs: pesewasToGhs(booking.agreedPesewas),
        fundedGhs: pesewasToGhs(booking.fundedPesewas),
      })),
    })),
  });
}
