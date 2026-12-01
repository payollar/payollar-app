import { NextResponse } from "next/server";
import { settleEventOrderPayment } from "@/lib/event-order-payment";
import { eventsBasePath } from "@/lib/events";

/** Paystack redirects the sponsor here after paying. The webhook records the payment too, in case they closed the tab. */
export async function GET(request) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "";
  const reference = new URL(request.url).searchParams.get("reference");
  const failUrl = `${baseUrl}/events?payment=failed`;

  if (!reference) return NextResponse.redirect(failUrl);

  try {
    const result = await settleEventOrderPayment(reference);
    const partnership = result.partnership || null;

    if (!partnership) return NextResponse.redirect(failUrl);

    const orderPath = `${eventsBasePath(partnership.partner.role) || "/events"}/orders/${partnership.id}`;
    if (result.ok) {
      return NextResponse.redirect(`${baseUrl}${orderPath}?payment=success`);
    }
    if (result.error === "amount_mismatch") {
      return NextResponse.redirect(`${baseUrl}${orderPath}?payment=mismatch`);
    }
    return NextResponse.redirect(`${baseUrl}${orderPath}?payment=failed`);
  } catch (error) {
    console.error("Paystack callback event order error:", error);
    return NextResponse.redirect(failUrl);
  }
}
