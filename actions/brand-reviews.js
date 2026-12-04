"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { NOTIFICATION_TYPES, notifyUser } from "@/lib/notifications";
import { hasWorkedWithBrand } from "@/lib/public-client-profile";

const MAX_COMMENT = 1000;

async function requireCreator() {
  const auth = await getAuthUserId().catch(() => null);
  if (!auth?.userId) throw new Error("Please sign in to continue");
  const user = await db.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, name: true, role: true },
  });
  if (!user) throw new Error("Please sign in to continue");
  if (user.role !== "CREATOR") throw new Error("Only creators can review brands");
  return user;
}

/** Create or update the signed-in creator's review of a brand. */
export async function submitBrandReview(brandId, { rating, comment } = {}) {
  const user = await requireCreator();

  const stars = Math.round(Number(rating));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) throw new Error("Choose a rating from 1 to 5 stars");

  const text = String(comment || "").trim();
  if (text.length > MAX_COMMENT) throw new Error(`Keep your review under ${MAX_COMMENT} characters`);

  const brand = await db.user.findFirst({
    where: { id: String(brandId || ""), role: "CLIENT" },
    select: { id: true, companyName: true, name: true },
  });
  if (!brand) throw new Error("Brand not found");
  if (brand.id === user.id) throw new Error("You can't review yourself");

  if (!(await hasWorkedWithBrand(user.id, brand.id))) {
    throw new Error("You can review a brand after you've worked with them");
  }

  const existing = await db.brandReview.findUnique({
    where: { brandId_reviewerId: { brandId: brand.id, reviewerId: user.id } },
    select: { id: true },
  });

  await db.brandReview.upsert({
    where: { brandId_reviewerId: { brandId: brand.id, reviewerId: user.id } },
    create: { brandId: brand.id, reviewerId: user.id, rating: stars, comment: text || null },
    update: { rating: stars, comment: text || null },
  });

  if (!existing) {
    await notifyUser({
      userId: brand.id,
      actorId: user.id,
      type: NOTIFICATION_TYPES.BRAND_REVIEW,
      title: "You received a new review",
      body: `${user.name || "A creator"} rated you ${stars} out of 5.`,
      href: `/brands/${brand.id}`,
    });
  }

  revalidatePath(`/brands/${brand.id}`);
  return { success: true, updated: Boolean(existing) };
}

/** Remove the signed-in creator's own review of a brand. */
export async function deleteBrandReview(brandId) {
  const user = await requireCreator();
  await db.brandReview.deleteMany({ where: { brandId: String(brandId || ""), reviewerId: user.id } });
  revalidatePath(`/brands/${brandId}`);
  return { success: true };
}
