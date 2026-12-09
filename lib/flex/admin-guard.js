import { verifyAdmin } from "@/actions/admin";
import { getAuthUserId } from "@/lib/getAuthUserId";

export async function requireFlexAdmin() {
  const isAdmin = await verifyAdmin();
  if (!isAdmin) return null;
  const auth = await getAuthUserId();
  return { userId: auth?.userId || null };
}
