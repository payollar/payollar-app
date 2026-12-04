"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { NOTIFICATION_TYPES, notifyUser } from "@/lib/notifications";
import {
  MILESTONE_BONUS,
  MILESTONE_EVERY,
  affiliateTierForCount,
  generateReferralCode,
  normalizeReferralCode,
  readReferralCookie,
  rewardForRole,
  validateCustomReferralCode,
} from "@/lib/affiliate";

/** The signed-in user, any role. Null when signed out. */
async function currentUser() {
  const auth = await getAuthUserId().catch(() => null);
  if (!auth?.userId) return null;
  return db.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, name: true, role: true, referralCode: true, referredById: true },
  });
}

/**
 * Give a creator a referral code if they don't have one yet. Safe to call often.
 * Returns the code, or null when the user is not a creator.
 */
export async function ensureReferralCode(userId) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, referralCode: true },
  });
  if (!user || user.role !== "CREATOR") return null;
  if (user.referralCode) return user.referralCode;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateReferralCode();
    try {
      await db.user.update({ where: { id: user.id }, data: { referralCode: code } });
      return code;
    } catch (error) {
      if (error?.code !== "P2002") throw error; // Someone else took the code — retry.
    }
  }
  return null;
}

async function referralCookieFromRequest() {
  try {
    const headerList = await headers();
    return readReferralCookie(headerList.get("cookie"));
  } catch {
    return null;
  }
}

/**
 * Attach the visitor's referral cookie to a user, once. Called after the role
 * is chosen in onboarding. Never throws — attribution must not break signup.
 * Returns true when a new referral row was created.
 */
export async function attachReferralForUser(userId, { code: explicitCode = null } = {}) {
  try {
    if (!userId) return false;
    const code = normalizeReferralCode(explicitCode || (await referralCookieFromRequest()));
    if (!code) return false;

    const referred = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, referredById: true },
    });
    if (!referred || referred.referredById) return false; // Already attributed.
    if (referred.role !== "CLIENT" && referred.role !== "CREATOR") return false;

    const referrer = await db.user.findFirst({
      where: { referralCode: code, role: "CREATOR" },
      select: { id: true, name: true },
    });
    if (!referrer || referrer.id === referred.id) return false; // Unknown code or self-referral.

    await db.$transaction([
      db.referral.create({
        data: { referrerId: referrer.id, referredId: referred.id, code },
      }),
      db.user.update({
        where: { id: referred.id },
        data: { referredById: referrer.id },
      }),
    ]);

    await notifyUser({
      userId: referrer.id,
      actorId: referred.id,
      type: NOTIFICATION_TYPES.REFERRAL,
      title: "New affiliate signup",
      body: "Someone just joined Payollar with your invite. They earn you a reward once they qualify.",
      href: "/creator/affiliate",
    });
    return true;
  } catch (error) {
    console.error("attachReferralForUser failed:", error);
    return false;
  }
}

/** Pay credits into a wallet and ledger them as an affiliate reward. */
async function payAffiliateCredits(tx, { userId, amount, packageId }) {
  if (!userId || !amount || amount <= 0) return;
  await tx.creditTransaction.create({
    data: { userId, amount, type: "TASK_REWARD", packageId },
  });
  await tx.user.update({
    where: { id: userId },
    data: { credits: { increment: amount } },
  });
}

/**
 * Mark the user's pending referral as qualified and pay the referrer.
 * For creators this runs on verification; for clients on their first live campaign.
 * The referred person's bonus is held until their first real booking
 * (see releaseReferredBonus) so signups alone can't cash it in.
 * Idempotent: only a PENDING referral can move, so replays pay nothing.
 */
export async function qualifyReferralForUser(referredId) {
  try {
    if (!referredId) return null;
    const referral = await db.referral.findUnique({
      where: { referredId },
      select: {
        id: true,
        referrerId: true,
        referredId: true,
        status: true,
        referred: { select: { role: true, name: true } },
      },
    });
    if (!referral || referral.status === "QUALIFIED") return null;

    const reward = rewardForRole(referral.referred.role);
    if (!reward.referrer) return null;

    const now = new Date();
    let milestoneBonus = 0;
    try {
      await db.$transaction(async (tx) => {
        // Flip first, inside the same transaction as the payouts — a crash can
        // no longer leave a QUALIFIED referral whose referrer was never paid.
        const flipped = await tx.referral.updateMany({
          where: { id: referral.id, status: "PENDING" },
          data: {
            status: "QUALIFIED",
            rewardCredits: reward.referrer,
            referredBonus: reward.referred,
            qualifiedAt: now,
            rewardedAt: now,
          },
        });
        if (flipped.count === 0) throw new Error("Referral already qualified");

        await payAffiliateCredits(tx, {
          userId: referral.referrerId,
          amount: reward.referrer,
          packageId: `affiliate:referrer:${referral.id}`,
        });
        // Referred bonus is deliberately NOT paid here — releaseReferredBonus pays
        // it once the referred person makes their first real booking.

        const qualifiedCount = await tx.referral.count({
          where: { referrerId: referral.referrerId, status: "QUALIFIED" },
        });
        if (qualifiedCount > 0 && qualifiedCount % MILESTONE_EVERY === 0) {
          const packageId = `affiliate:milestone:${referral.referrerId}:${qualifiedCount}`;
          const already = await tx.creditTransaction.findFirst({
            where: { userId: referral.referrerId, packageId },
            select: { id: true },
          });
          if (!already) {
            await payAffiliateCredits(tx, { userId: referral.referrerId, amount: MILESTONE_BONUS, packageId });
            milestoneBonus = MILESTONE_BONUS;
          }
        }
      });
    } catch (error) {
      if (error?.message === "Referral already qualified") return null;
      throw error;
    }

    await notifyUser({
      userId: referral.referrerId,
      actorId: referral.referredId,
      type: NOTIFICATION_TYPES.REFERRAL_REWARD,
      title: "Affiliate reward earned",
      body: `${referral.referred.name || "Your referral"} qualified — ${reward.referrer} credits are in your wallet.${milestoneBonus ? ` Plus a ${milestoneBonus}-credit milestone bonus!` : ""}`,
      href: "/creator/affiliate",
    });
    await notifyUser({
      userId: referral.referredId,
      actorId: referral.referrerId,
      type: NOTIFICATION_TYPES.REFERRAL_REWARD,
      title: "Referral bonus waiting",
      body: `You joined with an invite — ${reward.referred} bonus credits unlock after your first booking.`,
      href: referral.referred.role === "CREATOR" ? "/creator" : "/client",
    });

    // Already booked before qualifying? Release the bonus immediately.
    await releaseReferredBonus(referral.referredId).catch(() => null);

    revalidatePath("/creator/affiliate");
    revalidatePath("/creator/payouts");
    return { referrerId: referral.referrerId, rewardCredits: reward.referrer, milestoneBonus };
  } catch (error) {
    console.error("qualifyReferralForUser failed:", error);
    return null;
  }
}

/**
 * Pay the referred person's bonus once they have their first real booking
 * (a SCHEDULED or COMPLETED appointment, on either side). Call after any
 * booking is scheduled. Safe to call repeatedly — the credit ledger is the
 * idempotency key, so the bonus pays exactly once.
 */
export async function releaseReferredBonus(userId) {
  try {
    if (!userId) return null;
    const referral = await db.referral.findUnique({
      where: { referredId: userId },
      select: { id: true, status: true, referredBonus: true },
    });
    if (!referral || referral.status !== "QUALIFIED" || !referral.referredBonus) return null;

    const packageId = `affiliate:referred:${referral.id}`;
    const already = await db.creditTransaction.findFirst({
      where: { userId, packageId },
      select: { id: true },
    });
    if (already) return null;

    const booking = await db.appointment.findFirst({
      where: {
        status: { in: ["SCHEDULED", "COMPLETED"] },
        OR: [{ creatorId: userId }, { clientId: userId }],
      },
      select: { id: true },
    });
    if (!booking) return null;

    await db.$transaction(async (tx) => {
      const raced = await tx.creditTransaction.findFirst({
        where: { userId, packageId },
        select: { id: true },
      });
      if (raced) return;
      await payAffiliateCredits(tx, { userId, amount: referral.referredBonus, packageId });
    });

    const referred = await db.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    await notifyUser({
      userId,
      type: NOTIFICATION_TYPES.REFERRAL_REWARD,
      title: "Referral bonus in your wallet",
      body: `${referral.referredBonus} bonus credits were added because you joined with an invite and made your first booking.`,
      href: referred?.role === "CREATOR" ? "/creator/payouts" : "/client/settings",
    });
    revalidatePath("/creator/payouts");
    return { released: true };
  } catch (error) {
    console.error("releaseReferredBonus failed:", error);
    return null;
  }
}

/** Dashboard data for the signed-in creator. */
export async function getAffiliateDashboard() {
  const me = await currentUser();
  if (!me) return null;
  if (me.role !== "CREATOR") return null;

  const code = await ensureReferralCode(me.id);

  const [referrals, totalCount, qualifiedCount, earnedRows] = await Promise.all([
    db.referral.findMany({
      where: { referrerId: me.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        code: true,
        status: true,
        rewardCredits: true,
        referredBonus: true,
        createdAt: true,
        qualifiedAt: true,
        referred: { select: { id: true, name: true, imageUrl: true, role: true, specialty: true } },
      },
    }),
    db.referral.count({ where: { referrerId: me.id } }),
    db.referral.count({ where: { referrerId: me.id, status: "QUALIFIED" } }),
    db.creditTransaction.findMany({
      where: { userId: me.id, packageId: { startsWith: "affiliate:" }, amount: { gt: 0 } },
      select: { amount: true },
    }),
  ]);

  const earnedCredits = earnedRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const tier = affiliateTierForCount(qualifiedCount);
  const conversion = totalCount > 0 ? Math.round((qualifiedCount / totalCount) * 100) : 0;

  return {
    code,
    total: totalCount,
    qualifiedCount,
    pendingCount: Math.max(0, totalCount - qualifiedCount),
    earnedCredits,
    conversion,
    tier,
    referrals: referrals.map((row) => ({
      id: row.id,
      status: row.status,
      rewardCredits: row.rewardCredits,
      createdAt: row.createdAt,
      qualifiedAt: row.qualifiedAt,
      referred: row.referred,
    })),
  };
}

/** Public, non-sensitive program numbers for the /affiliate landing page. */
export async function getPublicAffiliateStats() {
  try {
    const [qualified, pending, earnedRows, creators] = await Promise.all([
      db.referral.count({ where: { status: "QUALIFIED" } }),
      db.referral.count({ where: { status: "PENDING" } }),
      db.creditTransaction.findMany({
        where: { packageId: { startsWith: "affiliate:" }, amount: { gt: 0 } },
        select: { amount: true },
      }),
      db.user.count({ where: { role: "CREATOR" } }),
    ]);
    const totalCreditsPaid = earnedRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    return { qualified, pending, totalCreditsPaid, creators };
  } catch {
    return { qualified: 0, pending: 0, totalCreditsPaid: 0, creators: 0 };
  }
}

// NOTE: AFFILIATE_COOKIE lives in lib/affiliate.js. A "use server" file can only
// export async functions, so it must never be re-exported from here.

/** Live availability check for a creator-chosen referral code. */
export async function checkReferralCode(raw) {
  try {
    const me = await currentUser();
    if (!me || me.role !== "CREATOR") return { ok: false, error: "Creator account required" };
    const check = validateCustomReferralCode(raw);
    if (!check.ok) return check;
    if (me.referralCode === check.value) return { ok: true, available: true, mine: true, value: check.value };
    const taken = await db.user.findFirst({
      where: { referralCode: check.value },
      select: { id: true },
    });
    return { ok: true, available: !taken, value: check.value };
  } catch (error) {
    console.error("checkReferralCode failed:", error);
    return { ok: false, error: "Couldn't check that code right now." };
  }
}

/** Set (or change) the caller's custom referral code. One code per creator. */
export async function updateReferralCode(raw) {
  const me = await currentUser();
  if (!me || me.role !== "CREATOR") throw new Error("Creator account required");

  const check = validateCustomReferralCode(raw);
  if (!check.ok) throw new Error(check.error);
  const value = check.value;

  if (me.referralCode === value) return { success: true, code: value, unchanged: true };

  // Make sure the creator has a code slot; custom code replaces it in one update.
  const taken = await db.user.findFirst({
    where: { referralCode: value },
    select: { id: true },
  });
  if (taken && taken.id !== me.id) throw new Error("That code is taken — try a variation.");

  try {
    await db.user.update({ where: { id: me.id }, data: { referralCode: value } });
  } catch (error) {
    if (error?.code === "P2002") throw new Error("That code was just taken — try a variation.");
    throw error;
  }

  revalidatePath("/creator/affiliate");
  return { success: true, code: value };
}
