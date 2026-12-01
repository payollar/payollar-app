import { EventProposalPageView } from "../../../../events/_views/proposal-page-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Negotiation - Payollar",
};

export default async function Page({ params }) {
  const { id } = await params;
  return <EventProposalPageView basePath="/media-agency/events" id={id} />;
}
