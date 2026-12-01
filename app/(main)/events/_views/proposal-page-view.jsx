import { redirect } from "next/navigation";

/** Negotiations now open inside Messages. Old dashboard links land there. */
export async function EventProposalPageView({ id }) {
  redirect(`/messages/event/${id}`);
}
