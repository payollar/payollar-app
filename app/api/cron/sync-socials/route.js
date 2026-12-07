import { NextResponse } from "next/server";
import { syncYouTubeForAllCreators } from "@/lib/social-sync-youtube";
import { syncTikTokForAllCreators } from "@/lib/social-sync-tiktok";
import {
  syncInstagramForAllCreators,
  syncFacebookForAllCreators,
  syncXForAllCreators,
  syncLinkedInForAllCreators,
} from "@/lib/social-sync-meta";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Keep within common Vercel plan limits; stale filter keeps daily runs short. */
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

function summarize(summary, matchedKey) {
  return {
    scanned: summary.scanned,
    [matchedKey]: summary[matchedKey] ?? summary.matched,
    attempted: summary.attempted,
    synced: summary.synced,
    skipped: summary.skipped,
    failed: summary.failed,
  };
}

/**
 * Daily refresh of social audience counts.
 * Auth: Authorization: Bearer $CRON_SECRET  (or ?secret=)
 * Schedule: vercel.json → 06:00 UTC
 *
 * Query:
 *   onlyMissing=1     → only never-synced / missing counts
 *   staleHours=20     → only rows older than N hours (default 20)
 *   full=1            → ignore stale filter; sync everyone with links
 *   limit=N           → cap per platform
 */
export async function GET(request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();

  try {
    const url = new URL(request.url);
    const onlyMissing = url.searchParams.get("onlyMissing") === "1";
    const full = url.searchParams.get("full") === "1";
    const limitRaw = url.searchParams.get("limit");
    const staleRaw = url.searchParams.get("staleHours");
    const limit = limitRaw ? Number(limitRaw) : null;
    const staleHours = full
      ? null
      : staleRaw
        ? Number(staleRaw)
        : onlyMissing
          ? null
          : 20;

    const opts = {
      onlyMissing,
      staleHours:
        staleHours == null
          ? null
          : Number.isFinite(staleHours)
            ? staleHours
            : 20,
      limit: Number.isFinite(limit) ? limit : null,
    };

    // Sequential — Meta/TikTok lookups are rate-sensitive.
    const youtube = await syncYouTubeForAllCreators({ ...opts, delayMs: 60 });
    const tiktok = await syncTikTokForAllCreators({ ...opts, delayMs: 150 });
    const instagram = await syncInstagramForAllCreators({
      ...opts,
      delayMs: 350,
    });
    const facebook = await syncFacebookForAllCreators({
      ...opts,
      delayMs: 350,
    });
    const x = await syncXForAllCreators({ ...opts, delayMs: 200 });
    const linkedin = await syncLinkedInForAllCreators({
      ...opts,
      delayMs: 400,
    });

    return NextResponse.json({
      success: true,
      ranAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      options: {
        onlyMissing,
        full,
        staleHours: opts.staleHours,
        limit: opts.limit,
      },
      youtube: summarize(youtube, "withYoutube"),
      tiktok: summarize(tiktok, "withTikTok"),
      instagram: summarize(instagram, "matched"),
      facebook: summarize(facebook, "matched"),
      x: summarize(x, "matched"),
      linkedin: summarize(linkedin, "matched"),
    });
  } catch (error) {
    console.error("cron sync-socials:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "sync_failed",
        durationMs: Date.now() - startedAt,
      },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  return GET(request);
}
