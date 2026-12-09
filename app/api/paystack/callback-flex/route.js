import { NextResponse } from "next/server";
import { settleFlexPayment } from "@/lib/flex/settle-payment";

/** Paystack redirects here after a Flex deposit or installment. The webhook settles the same reference. */
export async function GET(request) {
  const reference = new URL(request.url).searchParams.get("reference");
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "";
  const destination = `${baseUrl}/client/media`;

  if (!reference) {
    return NextResponse.redirect(`${destination}?success=0&error=missing_reference`);
  }

  const settled = await settleFlexPayment({ reference });
  if (!settled.ok) {
    return NextResponse.redirect(
      `${destination}?success=0&error=${encodeURIComponent(settled.error || "payment_failed")}`
    );
  }

  const plan = settled.planId ? `&plan=${settled.planId}` : "";
  return NextResponse.redirect(`${destination}?success=1&payment=flex${plan}`);
}
