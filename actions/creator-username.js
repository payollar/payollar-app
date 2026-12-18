"use server";

import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { revalidatePath } from "next/cache";
import {
  RESERVED_USERNAMES,
  usernameBaseFromName,
  validateCreatorUsername,
} from "@/lib/creator-profile-url";

async function getSignedInCreator() {
  const authResult = await getAuthUserId();
  if (!authResult?.userId) return null;
  const user = await db.user.findUnique({
    where: { id: authResult.userId },
    select: { id: true, name: true, role: true, username: true },
  });
  return user?.role === "CREATOR" ? user : null;
}

async function isUsernameTaken(username, excludeUserId) {
  const [userHit, agencyHit] = await Promise.all([
    db.user.findFirst({
      where: {
        username,
        ...(excludeUserId ? { NOT: { id: excludeUserId } } : {}),
      },
      select: { id: true },
    }),
    db.mediaAgency.findFirst({
      where: { username },
      select: { id: true },
    }),
  ]);
  return !!(userHit || agencyHit);
}

/** Live availability check for the settings input. */
export async function checkCreatorUsername(raw) {
  const creator = await getSignedInCreator();
  if (!creator) return { available: false, error: "Unauthorized" };

  const check = validateCreatorUsername(raw);
  if (!check.ok) return { available: false, error: check.error };

  const taken = await isUsernameTaken(check.value, creator.id);
  return taken
    ? { available: false, error: "That username is already taken" }
    : { available: true, username: check.value };
}

/** Save the signed-in creator's username. */
export async function saveCreatorUsername(raw) {
  const creator = await getSignedInCreator();
  if (!creator) return { success: false, error: "Unauthorized" };

  const check = validateCreatorUsername(raw);
  if (!check.ok) return { success: false, error: check.error };

  if (await isUsernameTaken(check.value, creator.id)) {
    return { success: false, error: "That username is already taken" };
  }

  try {
    await db.user.update({
      where: { id: creator.id },
      data: { username: check.value },
    });
  } catch (error) {
    // Unique constraint hit by a concurrent save
    if (error?.code === "P2002") {
      return { success: false, error: "That username is already taken" };
    }
    throw error;
  }

  revalidatePath("/creator/profile");
  return { success: true, username: check.value };
}

/**
 * Give the signed-in creator a username from their name if they don't have one.
 * Existing usernames are never changed here.
 */
export async function ensureCreatorUsername() {
  const creator = await getSignedInCreator();
  if (!creator) return { username: null };
  if (creator.username) return { username: creator.username };

  const base = usernameBaseFromName(creator.name);
  for (let i = 0; i < 1000; i++) {
    const suffix = i === 0 ? "" : String(i);
    const candidate = `${base.slice(0, 30 - suffix.length)}${suffix}`;
    if (candidate.length < 3 || RESERVED_USERNAMES.has(candidate)) continue;
    if (validateCreatorUsername(candidate).ok === false) continue;
    if (await isUsernameTaken(candidate, creator.id)) continue;

    try {
      await db.user.update({
        where: { id: creator.id },
        data: { username: candidate },
      });
      revalidatePath("/creator/profile");
      return { username: candidate };
    } catch (error) {
      if (error?.code !== "P2002") throw error;
    }
  }
  return { username: null };
}

/**
 * Public lookup for payollar.com/{username}.
 * Only verified creators are public, matching getDoctorById.
 */
export async function resolveCreatorUsername(raw) {
  const username = String(raw || "").trim().toLowerCase();
  if (!username) return null;
  const creator = await db.user.findFirst({
    where: {
      username,
      role: "CREATOR",
      verificationStatus: "VERIFIED",
    },
    select: { id: true },
  });
  return creator?.id || null;
}
