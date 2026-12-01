import { notFound, redirect } from "next/navigation";
import { getEventProposalThread, getEventViewer } from "@/actions/events";
import { EventProposalThread } from "../_components/proposal-thread";

/** Negotiation thread for one proposal. Only the organizer and the sponsor can open it. */
export async function EventProposalPageView({ basePath, id }) {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false }));
  if (!viewer.signedIn) redirect(`/sign-in?redirect_url=${basePath}/proposals/${id}`);

  const data = await getEventProposalThread(id).catch(() => null);
  if (!data) notFound();

  return <EventProposalThread data={data} basePath={basePath} />;
}
