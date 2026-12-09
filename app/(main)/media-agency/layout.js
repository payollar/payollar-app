import { DashboardShell } from "@/components/dashboard-shell";
import { MediaAgencySidebar } from "./_components/media-agency-sidebar";
import { MediaAgencyTypeGate } from "./_components/media-agency-type-gate";
import { checkUser } from "@/lib/checkUser";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Payollar — Media agency",
  description: "Manage listings, bookings, rate cards, and campaign reporting",
};

export default async function MediaAgencyDashboardLayout({ children }) {
  const user = await checkUser();

  if (!user) {
    redirect("/media-agency/sign-in?redirect_url=/media-agency");
  }

  if (user.role !== "MEDIA_AGENCY") {
    redirect("/");
  }

  return (
    <DashboardShell
      sidebar={<MediaAgencySidebar flexEnabled={isFlexPaymentsEnabled()} />}
      panelAttr="data-media-agency-dashboard-nav"
    >
      <MediaAgencyTypeGate>{children}</MediaAgencyTypeGate>
    </DashboardShell>
  );
}
