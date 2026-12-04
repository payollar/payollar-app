import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { CreatorLeaderboard } from "../_components/creator-leaderboard";
import {
  CREATOR_LEADERBOARD_DEMO,
  computeLeaderboardEntry,
  getLeaderboardWindows,
} from "@/lib/creator-leaderboard";

export const dynamic = "force-dynamic";

/**
 * Real leaderboard: verified creators, scored per date window from bookings,
 * campaign decisions, product sales and qualified affiliate referrals.
 * Each window also has a previous equal-length window for rank change.
 */
async function loadAllWindows(currentUserId) {
  const windows = getLeaderboardWindows();

  const creators = await db.user.findMany({
    where: { role: "CREATOR", verificationStatus: "VERIFIED" },
    select: { id: true, name: true, imageUrl: true, specialty: true },
    take: 50,
  });
  if (!creators.length) return null;

  const ids = creators.map((creator) => creator.id);
  const [appointments, applications, purchases, referrals] = await Promise.all([
    db.appointment.findMany({
      where: { creatorId: { in: ids } },
      select: { creatorId: true, status: true, updatedAt: true },
      take: 8000,
    }),
    db.campaignApplication.findMany({
      where: { talentId: { in: ids } },
      select: { talentId: true, status: true, updatedAt: true },
      take: 8000,
    }),
    db.digitalProductSale.findMany({
      where: { sellerId: { in: ids }, status: "COMPLETED" },
      select: { sellerId: true, amount: true, createdAt: true },
      take: 8000,
    }),
    db.referral.findMany({
      where: { referrerId: { in: ids }, status: "QUALIFIED" },
      select: { referrerId: true, qualifiedAt: true },
      take: 4000,
    }),
  ]);

  const byCreator = new Map(creators.map((creator) => [creator.id, { appointments: [], applications: [], purchases: [], referrals: [] }]));
  for (const row of appointments) byCreator.get(row.creatorId)?.appointments.push(row);
  for (const row of applications) byCreator.get(row.talentId)?.applications.push(row);
  for (const row of purchases) byCreator.get(row.sellerId)?.purchases.push(row);
  for (const row of referrals) {
    if (row.qualifiedAt) byCreator.get(row.referrerId)?.referrals.push(row);
  }

  const inWindow = (date, from, to) => {
    const time = new Date(date).getTime();
    return time >= from.getTime() && time <= to.getTime();
  };

  const buildEntries = (from, to) =>
    creators
      .map((creator) => {
        const buckets = byCreator.get(creator.id) || { appointments: [], applications: [], purchases: [], referrals: [] };
        return computeLeaderboardEntry({
          creator,
          appointments: buckets.appointments.filter((a) => inWindow(a.updatedAt, from, to)),
          applications: buckets.applications.filter((a) => inWindow(a.updatedAt, from, to)),
          purchases: buckets.purchases.filter((p) => inWindow(p.createdAt, from, to)),
          referrals: buckets.referrals.filter((r) => inWindow(r.qualifiedAt, from, to)),
        });
      })
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value || b.winRate - a.winRate || b.score - a.score);

  const runs = {};
  for (const [runId, w] of Object.entries(windows)) {
    const entries = buildEntries(w.from, w.to);
    const previous = buildEntries(w.previousFrom, w.previousTo);
    const previousRank = new Map(previous.map((entry, index) => [entry.userId, index + 1]));
    for (const [index, entry] of entries.entries()) {
      const prev = previousRank.get(entry.userId);
      entry.rankChange = prev ? prev - (index + 1) : 0;
    }
    // Always show the viewer on their own board, even with no activity in the window.
    if (currentUserId && !entries.some((entry) => entry.userId === currentUserId)) {
      const creator = creators.find((c) => c.id === currentUserId);
      if (creator) {
        const buckets = byCreator.get(creator.id) || { appointments: [], applications: [], purchases: [], referrals: [] };
        entries.push(
          computeLeaderboardEntry({
            creator,
            appointments: buckets.appointments.filter((a) => inWindow(a.updatedAt, w.from, w.to)),
            applications: buckets.applications.filter((a) => inWindow(a.updatedAt, w.from, w.to)),
            purchases: buckets.purchases.filter((p) => inWindow(p.createdAt, w.from, w.to)),
            referrals: buckets.referrals.filter((r) => inWindow(r.qualifiedAt, w.from, w.to)),
          })
        );
      }
    }
    runs[runId] = {
      id: runId,
      label: w.label,
      fromDate: w.from.toISOString(),
      toDate: w.to.toISOString(),
      entries,
    };
  }
  return runs;
}

export default async function CreatorLeaderboardPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "CREATOR") {
    redirect("/onboarding");
  }

  if (user?.verificationStatus !== "VERIFIED") {
    redirect("/creator/verification");
  }

  let runs = null;
  try {
    runs = await loadAllWindows(user.id);
  } catch (error) {
    console.error("Creator leaderboard load failed:", error);
  }

  // Fall back to the sample board only when there are no verified creators at all.
  if (!runs || Object.values(runs).every((run) => run.entries.length === 0)) {
    runs = {
      "24h": { id: "24h", label: "24h", fromDate: null, toDate: null, entries: CREATOR_LEADERBOARD_DEMO },
      "7d": { id: "7d", label: "7D", fromDate: null, toDate: null, entries: CREATOR_LEADERBOARD_DEMO },
      "30d": { id: "30d", label: "30D", fromDate: null, toDate: null, entries: CREATOR_LEADERBOARD_DEMO },
      seasonal: { id: "seasonal", label: "Seasonal", fromDate: null, toDate: null, entries: CREATOR_LEADERBOARD_DEMO },
    };
  }

  return (
    <CreatorLeaderboard
      currentUserId={user.id}
      currentUserName={user.name}
      runs={runs}
      entries={runs["7d"]?.entries || CREATOR_LEADERBOARD_DEMO}
    />
  );
}
