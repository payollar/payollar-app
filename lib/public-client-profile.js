import { db } from "@/lib/prisma";
import { socialLinksForDisplay, splitBrandLinks, websiteLabel } from "@/lib/creator-socials";

const REVIEW_LIMIT = 30;

/**
 * Whether a creator has actually worked with a brand, which is what lets them review it.
 * A creator qualifies with an accepted application to one of the brand's campaigns,
 * or a completed booking where the brand was the client.
 */
export async function hasWorkedWithBrand(creatorId, brandId) {
  if (!creatorId || !brandId || creatorId === brandId) return false;
  const [application, booking] = await Promise.all([
    db.campaignApplication.findFirst({
      where: { talentId: creatorId, status: "ACCEPTED", campaign: { clientId: brandId } },
      select: { id: true },
    }),
    db.appointment.findFirst({
      where: { creatorId, clientId: brandId, status: "COMPLETED" },
      select: { id: true },
    }),
  ]);
  return Boolean(application || booking);
}

/**
 * Public brand profile for a client. Only fields a brand is happy to show creators:
 * never email, credits, bank or payment details.
 * Returns null when the user does not exist or is not a client.
 *
 * `viewerId` is the signed-in user, used to work out whether they may leave a review
 * and to surface their own review.
 */
export async function getPublicClientProfile(id, viewerId = null) {
  if (!id) return null;

  const user = await db.user.findFirst({
    where: { id: String(id), role: "CLIENT" },
    select: {
      id: true,
      name: true,
      imageUrl: true,
      companyName: true,
      companyAbout: true,
      portfolioUrls: true,
      createdAt: true,
    },
  });
  if (!user) return null;

  const { handles, website } = splitBrandLinks(user.portfolioUrls || []);
  const socials = socialLinksForDisplay(handles);

  const [activeCampaigns, campaignsPosted, upcomingEvents, creatorsHired, reviews, ratingStats, viewer] =
    await Promise.all([
      db.campaign.findMany({
        where: { clientId: user.id, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          title: true,
          category: true,
          location: true,
          budgetMin: true,
          budgetMax: true,
          deadline: true,
          imageUrl: true,
          _count: { select: { applications: true } },
        },
      }),
      db.campaign.count({ where: { clientId: user.id, status: { in: ["ACTIVE", "CLOSED"] } } }),
      db.event.findMany({
        where: { organizerId: user.id, status: "PUBLISHED", startsAt: { gte: new Date() } },
        orderBy: { startsAt: "asc" },
        take: 12,
        select: { id: true, slug: true, title: true, category: true, city: true, startsAt: true, imageUrl: true },
      }),
      db.campaignApplication
        .findMany({
          where: { status: "ACCEPTED", campaign: { clientId: user.id } },
          distinct: ["talentId"],
          select: { talentId: true },
        })
        .then((rows) => rows.length),
      db.brandReview.findMany({
        where: { brandId: user.id },
        orderBy: { createdAt: "desc" },
        take: REVIEW_LIMIT,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          reviewerId: true,
          reviewer: { select: { id: true, name: true, imageUrl: true, username: true, specialty: true } },
        },
      }),
      db.brandReview.aggregate({
        where: { brandId: user.id },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      viewerId
        ? db.user.findUnique({ where: { id: viewerId }, select: { id: true, role: true } })
        : Promise.resolve(null),
    ]);

  const reviewCount = ratingStats._count._all;
  const averageRating = reviewCount > 0 ? Number(ratingStats._avg.rating || 0) : null;

  const myReview = viewerId ? reviews.find((review) => review.reviewerId === viewerId) || null : null;
  const isOwner = viewerId === user.id;
  const canReview =
    !isOwner && viewer?.role === "CREATOR" ? await hasWorkedWithBrand(viewerId, user.id) : false;

  return {
    id: user.id,
    displayName: user.companyName?.trim() || user.name?.trim() || "Brand",
    contactName: user.companyName?.trim() && user.name?.trim() ? user.name.trim() : null,
    imageUrl: user.imageUrl,
    about: user.companyAbout?.trim() || null,
    memberSince: user.createdAt,
    website: website ? { href: website, label: websiteLabel(website) } : null,
    socials,
    campaignsPosted,
    creatorsHired,
    activeCampaigns,
    upcomingEvents,
    reviewCount,
    averageRating,
    reviews: reviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      reviewer: review.reviewer,
    })),
    isOwner,
    viewerRole: viewer?.role || null,
    canReview,
    myReview: myReview ? { rating: myReview.rating, comment: myReview.comment || "" } : null,
  };
}
