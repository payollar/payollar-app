import { notFound, redirect } from "next/navigation";
import { getEventOrder, getEventViewer } from "@/actions/events";
import { EventOrderView } from "../_components/order-view";

/** Order (accepted partnership): payment, deliverables and event report. */
export async function EventOrderPageView({ basePath, id }) {
  const viewer = await getEventViewer().catch(() => ({ signedIn: false }));
  if (!viewer.signedIn) redirect(`/sign-in?redirect_url=${basePath}/orders/${id}`);

  const order = await getEventOrder(id).catch(() => null);
  if (!order) notFound();

  return <EventOrderView order={order} basePath={basePath} />;
}
