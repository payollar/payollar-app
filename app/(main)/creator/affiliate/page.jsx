import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { getAffiliateDashboard } from "@/actions/affiliate";
import { affiliateTierForCount } from "@/lib/affiliate";
import { AffiliateDashboard } from "../_components/affiliate-dashboard";

// Force dynamic rendering to avoid static generation issues with headers()
export const dynamic = "force-dynamic";

export default async function CreatorAffiliatePage() {
  const user = await getCurrentUser();

  if (user?.role !== "CREATOR") {
    redirect("/onboarding");
  }

  if (user?.verificationStatus !== "VERIFIED") {
    redirect("/creator/verification");
  }

  const data = await getAffiliateDashboard().catch((error) => {
    console.error("Failed to load affiliate dashboard:", error);
    return null;
  });

  // Never bounce a verified creator back to /onboarding if the data query fails.
  const safeData = data
    ? {
        ...data,
        referrals: data.referrals.map((referral) => ({
          ...referral,
          createdAt: referral.createdAt instanceof Date ? referral.createdAt.toISOString() : referral.createdAt,
          qualifiedAt: referral.qualifiedAt instanceof Date ? referral.qualifiedAt.toISOString() : referral.qualifiedAt,
        })),
      }
    : {
        code: user?.referralCode || "",
        total: 0,
        qualifiedCount: 0,
        pendingCount: 0,
        earnedCredits: 0,
        conversion: 0,
        tier: affiliateTierForCount(0),
        referrals: [],
      };

  return <AffiliateDashboard data={safeData} />;
}
