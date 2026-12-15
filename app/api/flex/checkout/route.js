import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { startFlexDeposit, startFlexFollowUp } from "@/lib/flex/checkout";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { FlexMoneyError } from "@/lib/flex/money";
import { FlexQuoteError } from "@/lib/flex/quote";
import { FlexSettleError } from "@/lib/flex/settle";

/**
 * A new Flex plan is sent for station approval and does not start a charge.
 * A planId starts a Paystack charge only after the station has accepted.
 * The schedule is recalculated on the server. This route does not mark the plan paid.
 */
export async function POST(request) {
  try {
    if (!isFlexPaymentsEnabled()) {
      return NextResponse.json({ error: "Payollar Flex is not enabled" }, { status: 404 });
    }

    const headersList = await headers();
    const session = await betterAuth.api.getSession({ headers: headersList });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const client = await db.user.findUnique({
      where: { id: session.user.id, role: "CLIENT" },
      select: { id: true, email: true, name: true, verificationStatus: true },
    });
    if (!client) {
      return NextResponse.json({ error: "Only clients can pay a Flex plan" }, { status: 403 });
    }

    const body = await request.json();
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).slice(0, 120) : null;
    const started = body.planId
      ? await startFlexFollowUp({
          client,
          planId: String(body.planId),
          kind: body.kind || "INSTALLMENT",
          principalPesewas: Number.isInteger(body.principalPesewas) ? body.principalPesewas : null,
          idempotencyKey,
        })
      : await startFlexDeposit({ client, body, idempotencyKey });

    return NextResponse.json(started);
  } catch (error) {
    if (
      error instanceof FlexQuoteError ||
      error instanceof FlexMoneyError ||
      error instanceof FlexSettleError
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Flex checkout error:", error);
    return NextResponse.json(
      { error: error.message || "Could not start the Flex payment" },
      { status: 500 }
    );
  }
}
