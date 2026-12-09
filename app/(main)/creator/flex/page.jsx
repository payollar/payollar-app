import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { CreatorPageShell } from "../_components/creator-page-shell";
import { FlexPartnerDesk } from "@/components/flex/flex-partner-desk";

export const dynamic = "force-dynamic";

export default async function CreatorFlexPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "CREATOR") redirect("/onboarding");
  return (
    <CreatorPageShell
      eyebrow="Partners"
      title="Payollar Flex"
      description="Accept Flex on your account and respond when a client asks to pay over time."
    >
      <FlexPartnerDesk variant="creator" />
    </CreatorPageShell>
  );
}
