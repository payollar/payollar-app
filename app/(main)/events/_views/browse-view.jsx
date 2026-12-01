import { listPublishedEvents, getEventViewer } from "@/actions/events";
import { eventsBasePath } from "@/lib/events";
import { EventsBrowse } from "../_components/events-browse";

/**
 * Marketplace browse page.
 * - Inside a dashboard (embedded): cards open the dashboard event pages.
 * - Public (/events, header link): anyone can browse. Host and manage buttons
 *   point to the signed-in user's dashboard.
 */
export async function EventsBrowseView({ basePath, embedded = true }) {
  const [{ events }, viewer] = await Promise.all([
    listPublishedEvents().catch(() => ({ events: [] })),
    getEventViewer().catch(() => ({ signedIn: false, canOrganize: false })),
  ]);

  const dashboardBase = embedded ? basePath : eventsBasePath(viewer.role) || basePath;

  return (
    <EventsBrowse
      events={events}
      viewer={viewer}
      basePath={basePath}
      dashboardBase={dashboardBase}
      embedded={embedded}
    />
  );
}
