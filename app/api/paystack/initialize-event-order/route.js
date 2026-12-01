import { NextResponse } from "next/server";
import { auth as betterAuth } from "@/lib/auth";
import { headers } from "next/headers";
import { db } from "@/lib/prisma";
import { initializeTransaction } from "@/lib/paystack";
import { buildMediaCheckoutFees } from "@/lib/media-fees";

/** Sponsor pays the cash for an agreed event order. Funds settle to Payollar's Paystack account and are held. */
export async function POST(request) {
  try {
    const session = await betterAuth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Please sign in to continue" }, { status: 401 });
    }

    const sponsor = await db.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, email: true },
    });

    const body = await request.json().catch(() => ({}));
    const partnership = await db.eventPartnership.findUnique({
      where: { id: String(body?.partnershipId || "") },
    });
    if (!sponsor || !partnership || partnership.partnerId !== sponsor.id) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (partnership.status !== "AGREED") {
      return NextResponse.json({ error: "This order is already complete" }, { status: 400 });
    }
    if (!(partnership.cashAmount > 0)) {
      return NextResponse.json({ error: "No cash payment is due on this order" }, { status: 400 });
    }
    if (partnership.paidAt) {
      return NextResponse.json({ error: "This payment has already been received" }, { status: 400 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "";
    const callbackUrl = `${baseUrl}/api/paystack/callback-event-order`;

    // Sponsor pays the agreed cash plus the platform and processing fees.
    const checkout = buildMediaCheckoutFees(partnership.cashAmount);
    const { authorizationUrl, reference } = await initializeTransaction({
      amount: checkout.charge,
      email: sponsor.email,
      callbackUrl,
      metadata: {
        purpose: "EVENT_ORDER",
        partnershipId: partnership.id,
        sponsorId: sponsor.id,
        cashAmount: checkout.agreedTotal,
        platformFee: checkout.platformFee,
        processingFee: checkout.processingFee,
      },
      currency: "GHS",
    });

    return NextResponse.json({
      authorizationUrl,
      reference,
      amount: checkout.charge,
      fees: checkout,
    });
  } catch (error) {
    console.error("Paystack initialize event order error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to start payment" },
      { status: 500 }
    );
  }
}
