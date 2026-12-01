import { EventOrderPageView } from "../../../../events/_views/order-page-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Order - Payollar",
};

export default async function Page({ params }) {
  const { id } = await params;
  return <EventOrderPageView basePath="/media-agency/events" id={id} />;
}
