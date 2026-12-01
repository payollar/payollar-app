import { EventsBrowseView } from "./_views/browse-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Events marketplace - Payollar",
  description:
    "Sponsor and partner with events. Brands, media houses and creators find events to back, and organizers find partners.",
};

/** Public marketplace, linked from the site header. */
export default function EventsMarketplacePage() {
  return <EventsBrowseView basePath="/events" embedded={false} />;
}
