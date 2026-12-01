import { redirect } from "next/navigation";
import { getEventViewer } from "@/actions/events";
import { eventsBasePath } from "@/lib/events";

export const dynamic = "force-dynamic";

/** Old public path. Opens the same page inside the partner dashboard. */
export default async function LegacyEventsRedirect() {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false }));
  if (!viewer.signedIn) redirect("/sign-in?redirect_url=/events/manage");

  const base = eventsBasePath(viewer.role);
  redirect(base ? `${base}/manage` : "/onboarding");
}
