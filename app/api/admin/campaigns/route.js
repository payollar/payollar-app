import { NextResponse } from "next/server";
import { getAdminCampaigns } from "@/actions/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await getAdminCampaigns();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Error fetching admin campaigns:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch campaigns" },
      { status: error.message === "Unauthorized" ? 401 : 500 }
    );
  }
}
