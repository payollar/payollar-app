import { redirect } from "next/navigation";
import { getCurrentUser } from "@/actions/onboarding";
import { DashboardShell } from "@/components/dashboard-shell";
import { ClientSidebar } from "../client/_components/client-sidebar";
import { getClientSetupChecklist } from "@/lib/client-setup";
import { CreatorSidebar } from "../creator/_components/creator-sidebar";
import { MediaAgencySidebar } from "../media-agency/_components/media-agency-sidebar";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";

export const metadata = {
  title: "Messages - Payollar",
  description: "Chat with the other person on a booking.",
};

export default async function MessagesLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?redirect_url=/messages");

  const sidebar =
    user.role === "CLIENT" ? (
      <ClientSidebar setup={getClientSetupChecklist(user)} flexEnabled={isFlexPaymentsEnabled()} />
    ) : user.role === "MEDIA_AGENCY" ? (
      <MediaAgencySidebar flexEnabled={isFlexPaymentsEnabled()} />
    ) : (
      <CreatorSidebar flexEnabled={isFlexPaymentsEnabled()} />
    );
  const panelAttr =
    user.role === "CLIENT"
      ? "data-client-dashboard-nav"
      : user.role === "MEDIA_AGENCY"
        ? "data-media-agency-dashboard-nav"
        : "data-creator-dashboard-nav";

  return (
    <DashboardShell sidebar={sidebar} panelAttr={panelAttr}>
      {children}
    </DashboardShell>
  );
}
