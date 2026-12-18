"use server";

import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { revalidatePath } from "next/cache";
import { getMediaAgencyForUser } from "@/lib/team";
import {
  RESERVED_USERNAMES,
  usernameBaseFromName,
  validatePublicUsername,
} from "@/lib/creator-profile-url";

async function getSignedInAgency() {
  const authResult = await getAuthUserId();
  if (!authResult?.userId) return null;
  const user = await db.user.findUnique({
    where: { id: authResult.userId },
    select: { id: true, role: true },
  });
  if (!user || user.role !== "MEDIA_AGENCY") return null;
  return getMediaAgencyForUser(user.id, {
    id: true,
    agencyName: true,
    username: true,
    verificationStatus: true,
  });
}

async function isUsernameTaken(username, excludeAgencyId) {
  const [userHit, agencyHit] = await Promise.all([
    db.user.findFirst({
      where: { username },
      select: { id: true },
    }),
    db.mediaAgency.findFirst({
      where: {
        username,
        ...(excludeAgencyId ? { NOT: { id: excludeAgencyId } } : {}),
      },
      select: { id: true },
    }),
  ]);
  return !!(userHit || agencyHit);
}

/** Live availability check for the settings input. */
export async function checkMediaAgencyUsername(raw) {
  const agency = await getSignedInAgency();
  if (!agency) return { available: false, error: "Unauthorized" };

  const check = validatePublicUsername(raw);
  if (!check.ok) return { available: false, error: check.error };

  const taken = await isUsernameTaken(check.value, agency.id);
  return taken
    ? { available: false, error: "That username is already taken" }
    : { available: true, username: check.value };
}

/** Save the signed-in media house public handle. */
export async function saveMediaAgencyUsername(raw) {
  const agency = await getSignedInAgency();
  if (!agency) return { success: false, error: "Unauthorized" };

  const check = validatePublicUsername(raw);
  if (!check.ok) return { success: false, error: check.error };

  if (await isUsernameTaken(check.value, agency.id)) {
    return { success: false, error: "That username is already taken" };
  }

  try {
    await db.mediaAgency.update({
      where: { id: agency.id },
      data: { username: check.value },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return { success: false, error: "That username is already taken" };
    }
    throw error;
  }

  revalidatePath("/media-agency/settings");
  revalidatePath(`/${check.value}`);
  if (agency.username) revalidatePath(`/${agency.username}`);
  return { success: true, username: check.value };
}

/**
 * Give the signed-in media house a username from agencyName if missing.
 * Existing usernames are never changed here.
 */
export async function ensureMediaAgencyUsername() {
  const agency = await getSignedInAgency();
  if (!agency) return { username: null };
  if (agency.username) return { username: agency.username };

  const base = usernameBaseFromName(agency.agencyName, "media");
  for (let i = 0; i < 1000; i++) {
    const suffix = i === 0 ? "" : String(i);
    const candidate = `${base.slice(0, 30 - suffix.length)}${suffix}`;
    if (candidate.length < 3 || RESERVED_USERNAMES.has(candidate)) continue;
    if (validatePublicUsername(candidate).ok === false) continue;
    if (await isUsernameTaken(candidate, agency.id)) continue;

    try {
      await db.mediaAgency.update({
        where: { id: agency.id },
        data: { username: candidate },
      });
      // No revalidatePath here — this runs during page render (dashboard/settings).
      return { username: candidate };
    } catch (error) {
      if (error?.code !== "P2002") throw error;
    }
  }
  return { username: null };
}

/**
 * Public lookup for payollar.com/{username} media houses.
 * Returns agency id or null.
 */
export async function resolveMediaAgencyUsername(raw) {
  const username = String(raw || "").trim().toLowerCase();
  if (!username) return null;
  const agency = await db.mediaAgency.findFirst({
    where: {
      username,
      verificationStatus: { not: "REJECTED" },
    },
    select: { id: true },
  });
  return agency?.id || null;
}
