import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { FlexMoneyError } from "@/lib/flex/money";
import { prepareFlexQuote } from "@/lib/flex/quote-request";
import { FlexQuoteError } from "@/lib/flex/quote";

/**
 * Preview a Payollar Flex schedule. This does not charge the client.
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
      select: { id: true, verificationStatus: true },
    });
    if (!client) {
      return NextResponse.json({ error: "Only clients can quote a Flex plan" }, { status: 403 });
    }

    const body = await request.json();
    const { quote } = await prepareFlexQuote(client, body);
    return NextResponse.json({ preview: true, ...quote });
  } catch (error) {
    if (error instanceof FlexQuoteError || error instanceof FlexMoneyError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error?.message === "Add at least one booking") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Flex quote error:", error);
    return NextResponse.json({ error: "Could not build a Flex quote" }, { status: 500 });
  }
}
