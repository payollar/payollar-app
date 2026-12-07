import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { getDoctorAvailability } from "@/actions/doctor";
import { getMySocialConnections } from "@/actions/social-stats";
import { ProfilePage } from "../_components/profile-page";

// Force dynamic rendering to avoid static generation issues with headers()
export const dynamic = 'force-dynamic';

export default async function CreatorProfilePage() {
  const user = await getCurrentUser();

  if (user?.role !== "CREATOR") {
    redirect("/onboarding");
  }

  if (user?.verificationStatus !== "VERIFIED") {
    redirect("/creator/verification");
  }

  // Get availability, but don't fail if it's not set
  const availabilityData = await getDoctorAvailability().catch(() => ({ slots: [] }));
  const socialConnections = await getMySocialConnections().catch(() => []);

  return (
    <ProfilePage
      user={user}
      availabilitySlots={availabilityData?.slots || []}
      socialConnections={socialConnections}
    />
  );
}
