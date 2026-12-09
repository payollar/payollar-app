import { NextResponse } from "next/server";
import { runFlexCycle } from "@/lib/flex/run-cycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request) {
  const secret = String(process.env.CRON_SECRET || "").trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;
  const url = new URL(request.url);
  return url.searchParams.get("secret") === secret;
}

/** Daily Flex reminders and overdue pause. Auth: Bearer $CRON_SECRET */
export async function POST(request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runFlexCycle();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Flex reminder cron failed:", error);
    return NextResponse.json({ error: "Flex reminder run failed" }, { status: 500 });
  }
}
