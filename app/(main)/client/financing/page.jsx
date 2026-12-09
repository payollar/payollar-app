import { getCurrentUser } from "@/actions/onboarding";
import { redirect } from "next/navigation";
import { FlexFinancing } from "../_components/flex-financing";

export const dynamic = "force-dynamic";

export default async function ClientFinancingPage() {
  const user = await getCurrentUser();
  if (user?.role !== "CLIENT") {
    redirect("/onboarding");
  }
  return <FlexFinancing />;
}
