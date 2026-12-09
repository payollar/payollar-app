import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { respondToCounter } from "@/lib/flex/partner-actions";

export async function POST(request, { params }) {
  try {
    const headersList = await headers();
    const session = await betterAuth.api.getSession({ headers: headersList });
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const client = await db.user.findUnique({
      where: { id: session.user.id, role: "CLIENT" },
      select: { id: true },
    });
    if (!client) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { planId } = await params;
    const body = await request.json();
    const result = await respondToCounter({
      clientId: client.id,
      planId,
      approvalId: body.approvalId,
      action: body.action,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not update the counter-offer" }, { status: error.status || 400 });
  }
}
