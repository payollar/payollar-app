"use server";

import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";

/**
 * Get-started checklist for the signed-in creator.
 * Completion is derived from real data, so ticks stay accurate without extra tracking.
 */
export async function getCreatorGetStartedChecklist() {
  const authResult = await getAuthUserId();
  if (!authResult?.userId) return { items: [], completed: 0, total: 0 };

  const user = await db.user.findUnique({
    where: { id: authResult.userId },
    select: {
      role: true,
      imageUrl: true,
      specialty: true,
      description: true,
      portfolioUrls: true,
      mobileMoneyNumber: true,
      bankAccountNumber: true,
      _count: {
        select: {
          skills: true,
          availabilities: true,
          services: true,
          campaignApplications: true,
        },
      },
    },
  });

  if (!user || user.role !== "CREATOR") {
    return { items: [], completed: 0, total: 0 };
  }

  const items = [
    {
      id: "profile",
      title: "Complete your profile",
      description: "Add a photo, your specialty and a short bio.",
      href: "/creator/profile",
      done: Boolean(
        user.imageUrl && user.specialty?.trim() && user.description?.trim()
      ),
    },
    {
      id: "skills",
      title: "Add your skills",
      description: "Help clients find you by what you do best.",
      href: "/creator/profile",
      done: user._count.skills > 0,
    },
    {
      id: "links",
      title: "Link your socials",
      description: "Show clients your best work.",
      href: "/creator/profile",
      done: (user.portfolioUrls || []).some((url) => String(url || "").trim()),
    },
    {
      id: "availability",
      title: "Set your availability",
      description: "Let clients know when you can be booked.",
      href: "/creator/availability",
      done: user._count.availabilities > 0,
    },
    {
      id: "service",
      title: "Create your first service",
      description: "Add what you offer and your rate.",
      href: "/creator/services",
      done: user._count.services > 0,
    },
    {
      id: "payout",
      title: "Add payout details",
      description: "Mobile money or bank account, so you can get paid.",
      href: "/creator/payouts",
      done: Boolean(user.mobileMoneyNumber || user.bankAccountNumber),
    },
    {
      id: "campaign",
      title: "Apply to a campaign",
      description: "Get discovered by brands looking for talent.",
      href: "/creator/applications",
      done: user._count.campaignApplications > 0,
    },
  ];

  return {
    items,
    completed: items.filter((item) => item.done).length,
    total: items.length,
  };
}
