import { auth as betterAuth } from "@/lib/auth";
import { headers } from "next/headers";
import { db } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { syncYouTubeForUserId } from "@/lib/social-sync-youtube";
import { syncTikTokForUserId } from "@/lib/social-sync-tiktok";
import {
  syncInstagramForUserId,
  syncFacebookForUserId,
  syncXForUserId,
  syncLinkedInForUserId,
} from "@/lib/social-sync-meta";
import { platformsPresentInUrls } from "@/lib/social-sync-utils";

const PLATFORM_SYNC = {
  youtube: ["youtubeSync", syncYouTubeForUserId],
  tiktok: ["tiktokSync", syncTikTokForUserId],
  instagram: ["instagramSync", syncInstagramForUserId],
  facebook: ["facebookSync", syncFacebookForUserId],
  x: ["xSync", syncXForUserId],
  linkedin: ["linkedinSync", syncLinkedInForUserId],
};

export async function PUT(request) {
  try {
    const headersList = await headers();
    const session = await betterAuth.api.getSession({
      headers: headersList,
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (!user || user.role !== "CREATOR") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const formData = await request.formData();
    const name = formData.get("name");
    const specialty = formData.get("specialty");
    const description = formData.get("description");
    const imageUrl = formData.get("imageUrl");
    const clearPortfolioUrls = formData.get("clearPortfolioUrls") === "1";
    const portfolioUrls = formData
      .getAll("portfolioUrls")
      .map((value) => String(value || "").trim())
      .filter(Boolean);

    const nextPortfolioUrls = clearPortfolioUrls
      ? []
      : portfolioUrls.length > 0
        ? portfolioUrls
        : user.portfolioUrls;

    const updatedUser = await db.user.update({
      where: { id: user.id },
      data: {
        name: name || user.name,
        specialty: specialty || user.specialty,
        description: description || user.description,
        ...(imageUrl ? { imageUrl: String(imageUrl) } : {}),
        portfolioUrls: nextPortfolioUrls,
      },
    });

    // Only sync platforms the creator actually linked — in parallel for speed.
    const present = platformsPresentInUrls(nextPortfolioUrls);
    const syncResults = {};

    // Mark removed platforms if they were cleared from the profile.
    const missing = Object.keys(PLATFORM_SYNC).filter(
      (platform) => !present.includes(platform)
    );
    if (missing.length > 0) {
      await db.socialConnection.updateMany({
        where: { userId: user.id, platform: { in: missing } },
        data: {
          status: "removed",
          lastSyncError: "Removed from profile",
        },
      });
    }

    await Promise.all(
      present.map(async (platform) => {
        const [key, syncFn] = PLATFORM_SYNC[platform];
        try {
          syncResults[key] = await syncFn(user.id);
        } catch (syncError) {
          console.error(`${key} after profile save:`, syncError);
          syncResults[key] = {
            success: false,
            error: syncError?.message || "sync_failed",
          };
        }
      })
    );

    return NextResponse.json({
      success: true,
      user: updatedUser,
      ...syncResults,
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
