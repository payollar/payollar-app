import { redirect } from "next/navigation";
import { getEventViewer } from "@/actions/events";
import { EventForm } from "../_components/event-form";

export async function EventsNewView({ basePath }) {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false, canOrganize: false }));
  if (!viewer.signedIn) redirect(`/sign-in?redirect_url=${basePath}/new`);
  if (!viewer.canOrganize) redirect("/onboarding");

  return <EventForm basePath={basePath} />;
}
