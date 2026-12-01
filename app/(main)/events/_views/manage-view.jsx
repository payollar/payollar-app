import { redirect } from "next/navigation";
import { getEventViewer, getEventWorkspace } from "@/actions/events";
import { EventsManage } from "../_components/events-manage";

export async function EventsManageView({ basePath }) {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false }));
  if (!viewer.signedIn) redirect(`/sign-in?redirect_url=${basePath}/manage`);

  const workspace = await getEventWorkspace().catch(() => null);
  if (!workspace) redirect("/onboarding");

  return <EventsManage workspace={workspace} viewer={viewer} basePath={basePath} />;
}
