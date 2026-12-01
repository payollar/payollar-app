import { EventsBrowseView } from "../../events/_views/browse-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Events - Payollar",
};

export default function DashboardEventsPage() {
  return <EventsBrowseView basePath="/media-agency/events" />;
}
