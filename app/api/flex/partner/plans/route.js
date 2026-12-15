import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { pesewasToGhs } from "@/lib/flex/money";
import { presentInstallment, presentMilestone } from "@/lib/flex/present";
import { requireFlexPartner } from "@/lib/flex/partner-session";

export async function GET(request) {
  const partner = await requireFlexPartner();
  if (!partner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const bookingWhere = partner.agencyId ? { agencyId: partner.agencyId } : { creatorId: partner.creatorId };
  const pendingWhere = partner.agencyId
    ? { status: "PENDING", agencyId: partner.agencyId }
    : { status: "PENDING", creatorId: partner.creatorId };
  if (new URL(request.url).searchParams.get("countOnly") === "1") {
    const pendingCount = await db.flexApproval.count({ where: pendingWhere });
    return NextResponse.json({ pendingCount });
  }
  const plans = await db.flexPaymentPlan.findMany({
    where: { bookings: { some: bookingWhere } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      installments: { orderBy: { sequence: "asc" } },
      bookings: {
        where: bookingWhere,
        include: {
          milestones: { orderBy: { sequence: "asc" } },
          approvals: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });

  return NextResponse.json({
    plans: plans.map((plan) => ({
      id: plan.id,
      status: plan.status,
      deliveryStatus: plan.deliveryStatus,
      schedule: plan.installments.map(presentInstallment),
      bookings: plan.bookings.map((booking) => {
        const approval = booking.approvals[0] || null;
        return {
          id: booking.id,
          title: booking.title,
          agreedGhs: pesewasToGhs(booking.agreedPesewas),
          fundedGhs: pesewasToGhs(booking.fundedPesewas),
          remainderGhs: pesewasToGhs(booking.agreedPesewas - booking.fundedPesewas),
          fullPayRequired: booking.fullPayRequired,
          approval: approval
            ? {
                id: approval.id,
                status: approval.status,
                depositPercent: approval.proposedSnapshot?.depositBps
                  ? approval.proposedSnapshot.depositBps / 100
                  : null,
                frequency: approval.proposedSnapshot?.frequency || null,
                note: approval.proposedSnapshot?.note || "",
              }
            : null,
          milestones: booking.milestones.map(presentMilestone),
        };
      }),
    })),
  });
}
