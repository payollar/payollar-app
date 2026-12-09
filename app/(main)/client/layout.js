import { DashboardShell } from "@/components/dashboard-shell";
import { getCurrentUser } from "@/actions/onboarding";
import { getClientSetupChecklist } from "@/lib/client-setup";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { ClientSidebar } from "./_components/client-sidebar";

export const metadata = {
  title: "Payollar — Client",
  description: "Manage campaigns, bookings, and your talent relationships",
};

export default async function ClientDashboardLayout({ children }) {
  const user = await getCurrentUser().catch(() => null);
  const setup = user?.role === "CLIENT" ? getClientSetupChecklist(user) : null;

  return (
    <DashboardShell sidebar={<ClientSidebar setup={setup} flexEnabled={isFlexPaymentsEnabled()} />} panelAttr="data-client-dashboard-nav">
      {children}
    </DashboardShell>
  );
}
