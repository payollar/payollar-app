import { notFound } from "next/navigation";
import { getPublishedEventBySlug } from "@/actions/events";
import { EventDetail } from "../_components/event-detail";

export async function eventDetailMetadata(slug) {
  const result = await getPublishedEventBySlug(slug).catch(() => null);
  if (!result) return { title: "Event not found - Payollar" };
  return {
    title: `${result.event.title} - Payollar`,
    description: result.event.description?.slice(0, 160),
  };
}

/** Event detail. Inside a dashboard (embedded) or on the public share page. */
export async function EventDetailView({ basePath, slug, embedded = false }) {
  const result = await getPublishedEventBySlug(slug).catch(() => null);
  if (!result) notFound();

  return <EventDetail event={result.event} viewer={result.viewer} basePath={basePath} embedded={embedded} />;
}
