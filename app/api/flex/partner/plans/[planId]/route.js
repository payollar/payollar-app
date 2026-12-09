import { NextResponse } from "next/server";
import { decidePartnerBooking } from "@/lib/flex/partner-actions";
import { requireFlexPartner } from "@/lib/flex/partner-session";

export async function POST(request, { params }) {
  try {
    const partner = await requireFlexPartner();
    if (!partner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { planId } = await params;
    const body = await request.json();
    const result = await decidePartnerBooking({
      partner,
      planId,
      bookingId: body.bookingId,
      action: body.action,
      proposal: {
        depositBps: body.depositPercent == null ? null : Math.round(Number(body.depositPercent) * 100),
        frequency: body.frequency,
        note: body.note,
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    const status = error.status || 400;
    return NextResponse.json({ error: error.message || "Could not update this booking" }, { status });
  }
}
