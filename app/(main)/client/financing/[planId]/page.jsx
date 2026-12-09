import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { FlexPlanDetail } from "../../_components/flex-plan-detail";

export const dynamic = "force-dynamic";

export default async function ClientFlexPlanPage({ params }) {
  const user = await getCurrentUser();
  if (user?.role !== "CLIENT") {
    redirect("/onboarding");
  }
  const { planId } = await params;
  return <FlexPlanDetail planId={planId} />;
}
