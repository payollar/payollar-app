import { notFound, redirect } from "next/navigation";
import { getEventProposalThread } from "@/actions/events";
import { eventsBasePath } from "@/lib/events";
import { getCurrentUser } from "@/actions/onboarding";
import { listUnifiedInboxChats } from "@/lib/unified-inbox";
import { MessagesWorkspace } from "../../_components/booking-thread";

export const dynamic = "force-dynamic";

export default async function EventMessagePage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?redirect_url=/messages");

  const { proposalId } = await params;
  const [thread, chats] = await Promise.all([
    getEventProposalThread(proposalId).catch(() => null),
    listUnifiedInboxChats().catch(() => []),
  ]);
  if (!thread) notFound();

  return (
    <MessagesWorkspace
      chats={Array.isArray(chats) ? chats : []}
      eventProposalId={proposalId}
      initialEventThread={thread}
      eventBasePath={eventsBasePath(user.role) || "/events"}
    />
  );
}
