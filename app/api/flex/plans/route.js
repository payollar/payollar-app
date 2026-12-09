import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { resolveClientCategory } from "@/lib/flex/eligibility";
import { pesewasToGhs } from "@/lib/flex/money";
import { clientDepositBps, TRUSTED_PAID_INVOICE_COUNT } from "@/lib/flex/policy-defaults";
import { presentPlan } from "@/lib/flex/present";

export async function GET() {
  try {
    const client = await requireClient();
    if (!client) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const plans = await db.flexPaymentPlan.findMany({
      where: { clientId: client.id },
      orderBy: { createdAt: "desc" },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        milestones: true,
        bookings: { select: { id: true, title: true } },
      },
    });

    const presented = plans.map(presentPlan);
    const open = presented.filter((plan) => !["COMPLETED", "CANCELLED"].includes(plan.status));
    const category = await clientCategory(client);
    const policy = await db.flexPolicy.findUnique({ where: { key: "default" } });
    const minimumDepositBps = policy ? clientDepositBps(policy, category) : null;

    return NextResponse.json({
      enabled: isFlexPaymentsEnabled(),
      clientCategory: category,
      minimumDepositPercent: minimumDepositBps == null ? null : minimumDepositBps / 100,
      summary: {
        agreedGhs: pesewasToGhs(plans.reduce((sum, plan) => sum + plan.agreedPesewas, 0)),
        paidGhs: pesewasToGhs(plans.reduce((sum, plan) => sum + plan.paidPesewas, 0)),
        outstandingGhs: pesewasToGhs(plans.reduce((sum, plan) => sum + plan.outstandingPesewas, 0)),
        active: open.length,
        overdue: presented.filter((plan) => plan.status === "OVERDUE").length,
        completed: presented.filter((plan) => plan.status === "COMPLETED").length,
        upcoming: presented.filter((plan) => plan.nextDueOn && !["COMPLETED", "CANCELLED"].includes(plan.status)).length,
      },
      plans: presented,
    });
  } catch (error) {
    console.error("Flex plans error:", error);
    return NextResponse.json({ error: "Could not load payment plans" }, { status: 500 });
  }
}

async function requireClient() {
  const headersList = await headers();
  const session = await betterAuth.api.getSession({ headers: headersList });
  if (!session?.user?.id) return null;
  return db.user.findUnique({
    where: { id: session.user.id, role: "CLIENT" },
    select: { id: true, verificationStatus: true },
  });
}

async function clientCategory(client) {
  const [paidInvoiceCount, overdueInstallmentCount] = await Promise.all([
    db.mediaInvoice.count({ where: { clientId: client.id, status: "PAID" } }),
    db.flexInstallment.count({
      where: { status: "OVERDUE", plan: { clientId: client.id } },
    }),
  ]);
  return resolveClientCategory({
    verificationStatus: client.verificationStatus,
    paidInvoiceCount,
    overdueInstallmentCount,
    trustedAfter: TRUSTED_PAID_INVOICE_COUNT,
  });
}
