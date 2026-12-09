import { DashboardShell } from "@/components/dashboard-shell";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { CreatorSidebar } from "./_components/creator-sidebar";

export const metadata = {
  title: "Payollar — Creator",
  description: "Manage your profile, bookings, and grow your creator business",
};

export default function CreatorDashboardLayout({ children }) {
  return (
    <DashboardShell sidebar={<CreatorSidebar flexEnabled={isFlexPaymentsEnabled()} />} panelAttr="data-creator-dashboard-nav">
      {children}
    </DashboardShell>
  );
}
