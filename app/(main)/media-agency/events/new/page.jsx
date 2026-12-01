import { EventsNewView } from "../../../events/_views/new-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Host an event - Payollar",
};

export default function DashboardNewEventPage() {
  return <EventsNewView basePath="/media-agency/events" />;
}
