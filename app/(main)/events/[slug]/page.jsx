import { EventDetailView, eventDetailMetadata } from "../_views/detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return eventDetailMetadata(slug);
}

/** Public share page for an approved event. Signed-in partners can open it from their dashboard. */
export default async function PublicEventPage({ params }) {
  const { slug } = await params;
  return <EventDetailView basePath="/events" slug={slug} />;
}
