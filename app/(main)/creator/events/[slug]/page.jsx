import { EventDetailView, eventDetailMetadata } from "../../../events/_views/detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return eventDetailMetadata(slug);
}

export default async function DashboardEventDetailPage({ params }) {
  const { slug } = await params;
  return <EventDetailView basePath="/creator/events" slug={slug} embedded />;
}
