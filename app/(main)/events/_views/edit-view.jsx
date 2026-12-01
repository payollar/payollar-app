import { notFound, redirect } from "next/navigation";
import { getEventForEdit, getEventViewer } from "@/actions/events";
import { EventForm } from "../_components/event-form";

/** Organizer edits an event they created. */
export async function EventEditView({ basePath, slug }) {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false, canOrganize: false }));
  if (!viewer.signedIn) redirect(`/sign-in?redirect_url=${basePath}/${slug}/edit`);
  if (!viewer.canOrganize) redirect("/onboarding");

  const event = await getEventForEdit(slug).catch(() => null);
  if (!event) notFound();

  return <EventForm basePath={basePath} initialEvent={event} />;
}
