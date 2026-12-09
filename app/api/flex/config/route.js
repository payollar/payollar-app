import { NextResponse } from "next/server";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";

export async function GET() {
  return NextResponse.json({ enabled: isFlexPaymentsEnabled() });
}
