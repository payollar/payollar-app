import { verifyAdmin } from "@/actions/admin";
import { redirect } from "next/navigation";
import { AdminFlex } from "../_components/admin-flex";

export const dynamic = "force-dynamic";

export default async function AdminFlexPage() {
  const isAdmin = await verifyAdmin();
  if (!isAdmin) redirect("/onboarding");
  return <AdminFlex />;
}
