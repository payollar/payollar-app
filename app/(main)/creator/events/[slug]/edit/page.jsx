import { EventEditView } from "../../../../events/_views/edit-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Edit event - Payollar",
};

export default async function Page({ params }) {
  const { slug } = await params;
  return <EventEditView basePath="/creator/events" slug={slug} />;
}
