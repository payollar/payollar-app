import { NextResponse } from "next/server";
import { refreshDeliveryReportMetricsBatch } from "@/lib/delivery-report-metrics-refresh";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request) {
  const secret = String(process.env.CRON_SECRET || "").trim();
  if (!secret) return false;

  const header = request.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;

  const url = new URL(request.url);
  if (url.searchParams.get("secret") === secret) return true;

  return false;
}

/**
 * Daily refresh of public post engagement on submitted/approved delivery reports.
 * Auth: Authorization: Bearer $CRON_SECRET  (or ?secret=)
 *
 * Query: limit=N  staleHours=20
 */
export async function GET(request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  try {
    const url = new URL(request.url);
    const limitRaw = url.searchParams.get("limit");
    const staleRaw = url.searchParams.get("staleHours");
    const limit = limitRaw ? Number(limitRaw) : 20;
    const staleHours = staleRaw ? Number(staleRaw) : 20;

    const summary = await refreshDeliveryReportMetricsBatch({
      limit: Number.isFinite(limit) ? limit : 20,
      staleHours: Number.isFinite(staleHours) ? staleHours : 20,
      delayMs: 250,
    });

    return NextResponse.json({
      success: true,
      ranAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      options: {
        limit: Number.isFinite(limit) ? limit : 20,
        staleHours: Number.isFinite(staleHours) ? staleHours : 20,
      },
      ...summary,
    });
  } catch (error) {
    console.error("cron refresh-delivery-metrics:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "refresh_failed",
        durationMs: Date.now() - startedAt,
      },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  return GET(request);
}
