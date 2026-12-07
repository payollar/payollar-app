import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * @deprecated Use /api/cron/sync-socials (YouTube + TikTok + Instagram + Facebook).
 * Kept as a redirect so old schedulers keep working.
 */
export async function GET(request) {
  const url = new URL(request.url);
  const target = new URL("/api/cron/sync-socials", url.origin);
  url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
  return NextResponse.redirect(target, 307);
}

export async function POST(request) {
  return GET(request);
}
