import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/actions/onboarding";
import { getClientMediaCampaignDetail } from "@/actions/client-media";
import { ClientCampaignDetailView } from "../../../../_components/campaign-detail-view";

export const dynamic = "force-dynamic";

export default async function ClientMediaCampaignPage({ params }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "CLIENT") {
    redirect("/onboarding");
  }

  const { bookingType, id } = await params;
  const result = await getClientMediaCampaignDetail(bookingType, id);
  if (!result?.success || !result.booking) {
    notFound();
  }

  return (
    <div className="min-h-full px-3 pb-6 sm:px-0">
      <ClientCampaignDetailView
        booking={result.booking}
        bookingType={result.bookingType}
        siblingBookings={result.siblingBookings}
        campaignLabel={result.campaignLabel}
        requestTotal={result.requestTotal}
        assets={result.assets}
        certificates={result.certificates}
        reports={result.reports}
        negotiateHref={result.negotiateHref}
      />
    </div>
  );
}
