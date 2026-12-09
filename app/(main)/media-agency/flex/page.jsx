import { checkUser } from "@/lib/checkUser";
import { redirect } from "next/navigation";
import { MediaAgencyPageShell } from "../_components/media-agency-page-shell";
import { FlexPartnerDesk } from "@/components/flex/flex-partner-desk";

export const dynamic = "force-dynamic";

export default async function MediaAgencyFlexPage() {
  const user = await checkUser();
  if (!user || user.role !== "MEDIA_AGENCY") redirect("/");
  return (
    <MediaAgencyPageShell
      eyebrow="Partners"
      title="Payollar Flex"
      description="Choose where clients can pay a deposit and installments, and respond to incoming plans."
    >
      <FlexPartnerDesk variant="agency" />
    </MediaAgencyPageShell>
  );
}
