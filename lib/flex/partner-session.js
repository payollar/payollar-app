import { headers } from "next/headers";
import { auth as betterAuth } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { getMediaAgencyForUser } from "@/lib/team";

export async function requireFlexPartner() {
  const headersList = await headers();
  const session = await betterAuth.api.getSession({ headers: headersList });
  if (!session?.user?.id) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  if (!user) return null;
  if (user.role === "CREATOR") {
    return { userId: user.id, creatorId: user.id, agencyId: null, role: "CREATOR" };
  }
  if (user.role === "MEDIA_AGENCY") {
    const agency = await getMediaAgencyForUser(user.id, { id: true });
    if (!agency) return null;
    return { userId: user.id, creatorId: null, agencyId: agency.id, role: "MEDIA_AGENCY" };
  }
  return null;
}
