"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/prisma";
import { checkUser } from "@/lib/checkUser";
import { syncYouTubeForUserId } from "@/lib/social-sync-youtube";
import { syncTikTokForUserId } from "@/lib/social-sync-tiktok";
import {
  syncInstagramForUserId,
  syncFacebookForUserId,
  syncXForUserId,
  syncLinkedInForUserId,
} from "@/lib/social-sync-meta";

async function requireCreator() {
  const user = await checkUser();
  if (!user || user.role !== "CREATOR") {
    throw new Error("Unauthorized");
  }
  return user;
}

function revalidateCreatorPaths() {
  revalidatePath("/creator/profile");
  revalidatePath("/creator");
  revalidatePath("/talents");
}

/**
 * Sync YouTube subscriber count from the creator's saved handle / portfolio URL.
 * Uses YOUTUBE_API_KEY (public forHandle lookup — no OAuth yet).
 */
export async function syncYouTubeStats() {
  const user = await requireCreator();
  const result = await syncYouTubeForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

/** Sync TikTok follower count from saved handle (public lookup, no OAuth). */
export async function syncTikTokStats() {
  const user = await requireCreator();
  const result = await syncTikTokForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

export async function syncInstagramStats() {
  const user = await requireCreator();
  const result = await syncInstagramForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

export async function syncFacebookStats() {
  const user = await requireCreator();
  const result = await syncFacebookForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

/** Sync X follower count from saved handle (public lookup via fxtwitter). */
export async function syncXStats() {
  const user = await requireCreator();
  const result = await syncXForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

/**
 * Sync LinkedIn follower count from saved profile/company URL (HTML scrape).
 * Company pages work best; personal profiles often hide public counts.
 */
export async function syncLinkedInStats() {
  const user = await requireCreator();
  const result = await syncLinkedInForUserId(user.id);
  if (result.success && !result.skipped) revalidateCreatorPaths();
  return result;
}

export async function getMySocialConnections() {
  const user = await requireCreator();
  return db.socialConnection.findMany({
    where: { userId: user.id, status: { not: "removed" } },
    orderBy: { platform: "asc" },
  });
}
