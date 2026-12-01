import { NextResponse } from "next/server";
import { getAdminEvents } from "@/actions/events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await getAdminEvents();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Error fetching admin events:", error);
    const unauthorized = error.message === "Unauthorized";
    return NextResponse.json(
      { success: false, error: unauthorized ? "Unauthorized" : "Failed to fetch events" },
      { status: unauthorized ? 401 : 500 }
    );
  }
}
