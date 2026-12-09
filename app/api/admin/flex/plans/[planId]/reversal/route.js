import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { requireFlexAdmin } from "@/lib/flex/admin-guard";
import { ghsToPesewas } from "@/lib/flex/money";
import { buildReversal } from "@/lib/flex/reversal";

export async function POST(request, { params }) {
  try {
    const admin = await requireFlexAdmin();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { planId } = await params;
    const body = await request.json();
    const amountPesewas = Number.isInteger(body.amountPesewas) ? body.amountPesewas : ghsToPesewas(body.amountGhs);

    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "FlexPaymentPlan" WHERE "id" = ${planId} FOR UPDATE`;
      const plan = await tx.flexPaymentPlan.findUnique({ where: { id: planId } });
      if (!plan) {
        const error = new Error("Payment plan was not found");
        error.status = 404;
        throw error;
      }
      const reversal = buildReversal({ plan, amountPesewas, memo: body.memo });
      await tx.flexPaymentPlan.update({
        where: { id: planId },
        data: {
          paidPesewas: reversal.paidPesewas,
          outstandingPesewas: reversal.outstandingPesewas,
        },
      });
      const entry = await tx.flexLedgerEntry.create({
        data: {
          planId,
          type: "REVERSAL",
          amountPesewas: reversal.entry.amountPesewas,
          currency: plan.currency,
          memo: reversal.entry.memo,
          meta: { actorId: admin.userId },
        },
      });
      await tx.flexAuditLog.create({
        data: {
          planId,
          actorId: admin.userId,
          action: "REVERSAL",
          meta: { amountPesewas, memo: reversal.entry.memo },
        },
      });
      return entry;
    });

    return NextResponse.json({ id: result.id });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not reverse this amount" }, { status: error.status || 400 });
  }
}
