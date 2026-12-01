import { EventsManageView } from "../../../events/_views/manage-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My events - Payollar",
};

export default function DashboardManageEventsPage() {
  return <EventsManageView basePath="/media-agency/events" />;
}
