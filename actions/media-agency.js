"use server";

import { db } from "@/lib/prisma";
import { checkUser } from "@/lib/checkUser";
import { priceRangeFromRateCard } from "@/lib/rate-card-price-range";
import { agencyAllowsListingType } from "@/lib/media-agency-type";

function parseListingCoords(listing) {
  const lat =
    listing?.latitude === null ||
    listing?.latitude === undefined ||
    listing?.latitude === ""
      ? null
      : Number(listing.latitude);
  const lng =
    listing?.longitude === null ||
    listing?.longitude === undefined ||
    listing?.longitude === ""
      ? null
      : Number(listing.longitude);
  const hasCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;
  return { lat: hasCoords ? lat : null, lng: hasCoords ? lng : null, hasCoords };
}

function assertBillboardHasMapPin(listing) {
  if (String(listing?.listingType || "").toUpperCase() !== "BILLBOARD") {
    return;
  }
  const { hasCoords } = parseListingCoords(listing);
  if (!hasCoords) {
    throw new Error(
      "Billboard sites need a map pin so buyers can find the location"
    );
  }
}

function listingCreateData(listing, agencyId = null) {
  assertBillboardHasMapPin(listing);
  const { lat, lng, hasCoords } = parseListingCoords(listing);
  return {
    ...(agencyId ? { agencyId } : {}),
    listingType: listing.listingType,
    name: listing.name,
    network: listing.network,
    location: listing.location,
    latitude: hasCoords ? lat : null,
    longitude: hasCoords ? lng : null,
    frequency: listing.frequency,
    description: listing.description,
    reach: listing.reach,
    demographics: listing.demographics || [],
    imageUrl: listing.imageUrl,
    priceRange: listing.priceRange,
    timeSlots: listing.timeSlots || [],
    status: "ACTIVE",
  };
}

/**
 * Submit media agency registration form
 * If user already has a MediaAgency (e.g. resubmitting for verification), updates it instead of creating.
 */
export async function submitMediaAgencyForm(data) {
  try {
    const {
      agencyName: submittedAgencyName,
      contactName,
      email,
      phone,
      city,
      region,
      country,
      listings, // Array of media listings
    } = data;

    // Get current user if authenticated
    let userId = null;
    try {
      const user = await checkUser();
      userId = user?.id || null;
    } catch (error) {
      // User not authenticated, continue without userId
    }

    const trimmedAgencyName = String(submittedAgencyName || "").trim();
    if (!trimmedAgencyName) {
      return { success: false, error: "Company name is required" };
    }

    const agencyData = {
      agencyName: trimmedAgencyName,
      contactName,
      email,
      phone,
      city,
      region,
      country: country || "Ghana",
    };

    // Validate billboard pins before any write
    if (Array.isArray(listings)) {
      for (const listing of listings) {
        assertBillboardHasMapPin(listing);
      }
    }

    // If user is authenticated, check for existing agency (unique on userId)
    if (userId) {
      const existingAgency = await db.mediaAgency.findUnique({
        where: { userId },
        include: { listings: true },
      });

      if (existingAgency) {
        const priorStatus = existingAgency.verificationStatus;
        // Keep verified agencies verified; otherwise re-queue for review
        const nextStatus = priorStatus === "VERIFIED" ? "VERIFIED" : "PENDING";
        // Update existing agency instead of creating
        const agency = await db.mediaAgency.update({
          where: { id: existingAgency.id },
          data: {
            ...agencyData,
            verificationStatus: nextStatus,
          },
          include: { listings: true },
        });

        // Optionally add new listings if provided
        let resultAgency = agency;
        if (listings && listings.length > 0) {
          await db.mediaListing.createMany({
            data: listings.map((listing) =>
              listingCreateData(listing, agency.id)
            ),
          });
          resultAgency = await db.mediaAgency.findUnique({
            where: { id: agency.id },
            include: { listings: true },
          });
        }

        // Only alert when newly entering (or re-entering) the PENDING queue
        if (nextStatus === "PENDING" && priorStatus !== "PENDING") {
          await notifyMediaAgencyVerificationPending(resultAgency, {
            resubmitted: priorStatus === "REJECTED",
          });
        }
        return { success: true, agency: resultAgency };
      }
    }

    // Create new media agency (no existing agency for this user, or unauthenticated)
    const agency = await db.mediaAgency.create({
      data: {
        ...agencyData,
        verificationStatus: "PENDING",
        userId,
        listings:
          listings && listings.length > 0
            ? {
                create: listings.map((listing) => listingCreateData(listing)),
              }
            : undefined,
      },
      include: {
        listings: true,
      },
    });

    await notifyMediaAgencyVerificationPending(agency, { resubmitted: false });
    return { success: true, agency };
  } catch (error) {
    console.error("Error submitting media agency form:", error);
    return {
      success: false,
      error: error.message || "Failed to submit media agency form",
    };
  }
}

async function notifyMediaAgencyVerificationPending(agency, { resubmitted }) {
  if (!agency) return;
  try {
    const { sendVerificationReviewNeededEmail } = await import("@/lib/email");
    await sendVerificationReviewNeededEmail({
      kind: "MEDIA_AGENCY",
      name: agency.contactName,
      email: agency.email,
      agencyName: agency.agencyName,
      resubmitted: Boolean(resubmitted),
    });
  } catch (emailError) {
    console.error(
      "Media agency verification email failed:",
      emailError?.message || emailError
    );
  }
}

/**
 * Update the signed-in media agency's profile settings.
 */
export async function updateMediaAgencySettings(data) {
  try {
    const user = await checkUser();
    if (!user || user.role !== "MEDIA_AGENCY") {
      return { success: false, error: "Unauthorized" };
    }

    const agency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
    });

    if (!agency) {
      return { success: false, error: "Media agency profile not found" };
    }

    const agencyName = String(data?.agencyName || "").trim();
    const contactName = String(data?.contactName || "").trim();
    if (!agencyName || !contactName) {
      return { success: false, error: "Company name and contact person are required" };
    }

    const updated = await db.mediaAgency.update({
      where: { id: agency.id },
      data: {
        agencyName,
        contactName,
        phone: String(data?.phone || "").trim() || null,
        website: String(data?.website || "").trim() || null,
        address: String(data?.address || "").trim() || null,
        city: String(data?.city || "").trim() || null,
        region: String(data?.region || "").trim() || null,
        country: String(data?.country || "").trim() || "Ghana",
        description: String(data?.description || "").trim() || null,
        logoUrl: data?.logoUrl ? String(data.logoUrl).trim() : agency.logoUrl,
      },
    });

    return { success: true, agency: updated };
  } catch (error) {
    console.error("Error updating media agency settings:", error);
    return {
      success: false,
      error: error.message || "Failed to update settings",
    };
  }
}

/**
 * Get media agency by ID
 */
export async function getMediaAgency(id) {
  try {
    const agency = await db.mediaAgency.findUnique({
      where: { id },
      include: {
        listings: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
        },
        bookings: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
      },
    });

    return { success: true, agency };
  } catch (error) {
    console.error("Error fetching media agency:", error);
    return { 
      success: false, 
      error: error.message || "Failed to fetch media agency" 
    };
  }
}

/**
 * Get all published rate cards for public display.
 * Attaches linked listing summary when rateCard.listingId is set.
 */
export async function getPublishedRateCards(mediaType = null) {
  try {
    const where = {
      isPublished: true,
    };

    if (mediaType) {
      where.listingType = mediaType;
    }

    const rateCards = await db.rateCard.findMany({
      where,
      include: {
        agency: {
          select: {
            id: true,
            agencyName: true,
            verificationStatus: true,
          },
        },
      },
      orderBy: [
        { listingType: "asc" },
        { createdAt: "desc" },
      ],
    });

    const listingIds = [
      ...new Set(
        rateCards.map((card) => card.listingId).filter(Boolean)
      ),
    ];
    const listings =
      listingIds.length > 0
        ? await db.mediaListing.findMany({
            where: { id: { in: listingIds } },
            select: {
              id: true,
              name: true,
              location: true,
              imageUrl: true,
              listingType: true,
              agencyId: true,
            },
          })
        : [];
    const listingById = Object.fromEntries(
      listings.map((listing) => [listing.id, listing])
    );

    const enriched = rateCards.map((card) => ({
      ...card,
      listing: card.listingId ? listingById[card.listingId] || null : null,
    }));

    return { success: true, rateCards: enriched };
  } catch (error) {
    console.error("Error fetching rate cards:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch rate cards",
      rateCards: [],
    };
  }
}

/**
 * Get all active media listings (stations) for public selection
 */
export async function getActiveMediaListings(mediaType = null) {
  try {
    const where = {
      status: "ACTIVE",
    };

    if (mediaType) {
      where.listingType = mediaType;
    }

    const baseInclude = {
      agency: {
        select: {
          id: true,
          agencyName: true,
          username: true,
          verificationStatus: true,
        },
      },
      packages: {
        orderBy: { sortOrder: "asc" },
      },
    };
    
    const listings = await db.mediaListing.findMany({
      where,
      include: baseInclude,
      orderBy: [
        { listingType: "asc" },
        { name: "asc" },
      ],
    });

    const listingIds = listings.map((l) => l.id).filter(Boolean);
    const publishedCards =
      listingIds.length > 0
        ? await db.rateCard.findMany({
            where: {
              listingId: { in: listingIds },
              isPublished: true,
            },
            select: {
              id: true,
              listingId: true,
              sections: {
                select: {
                  tables: {
                    select: {
                      columns: {
                        where: { dataType: "CURRENCY" },
                        select: { id: true },
                      },
                      rows: {
                        select: {
                          cells: {
                            select: { columnId: true, value: true },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          })
        : [];

    const cardByListingId = new Map();
    for (const card of publishedCards) {
      if (!card.listingId) continue;
      // Prefer the first published card per listing (one card per station)
      if (!cardByListingId.has(card.listingId)) {
        cardByListingId.set(card.listingId, card);
      }
    }

    const enriched = listings.map((listing) => {
      const card = cardByListingId.get(listing.id) || null;
      const derivedRange = card ? priceRangeFromRateCard(card) : null;
      const packagePrices = (listing.packages || [])
        .map((pkg) => Number(pkg.price))
        .filter((n) => Number.isFinite(n) && n > 0);
      const packageRange =
        packagePrices.length > 0
          ? `₵${Math.min(...packagePrices).toLocaleString("en-GH", {
              maximumFractionDigits: 0,
            })}+`
          : null;
      const priceRange =
        (listing.priceRange && String(listing.priceRange).trim()) ||
        packageRange ||
        derivedRange ||
        null;
      return {
        ...listing,
        priceRange,
        rateCardId: card?.id || null,
        priceRangeSource: listing.priceRange
          ? "listing"
          : packageRange
            ? "packages"
            : derivedRange
              ? "rate_card"
              : null,
      };
    });

    return { success: true, listings: enriched };
  } catch (error) {
    console.error("Error fetching media listings:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch media listings",
      listings: [],
    };
  }
}

/**
 * Get media agency by user ID
 */
export async function getMediaAgencyByUserId(userId) {
  try {
    const agency = await db.mediaAgency.findUnique({
      where: { userId },
      include: {
        listings: {
          orderBy: { createdAt: "desc" },
        },
        bookings: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return { success: true, agency };
  } catch (error) {
    console.error("Error fetching media agency by user ID:", error);
    return { 
      success: false, 
      error: error.message || "Failed to fetch media agency" 
    };
  }
}

/**
 * Add a new media listing to an existing agency
 */
export async function addMediaListing(agencyId, listingData) {
  try {
    const agency = await db.mediaAgency.findUnique({
      where: { id: agencyId },
      select: {
        primaryMediaType: true,
        mediaTypes: true,
        email: true,
        user: { select: { email: true } },
      },
    });
    if (
      agency &&
      !agencyAllowsListingType(
        agency.primaryMediaType,
        listingData.listingType,
        {
          email: agency.user?.email,
          agencyEmail: agency.email,
          mediaTypes: agency.mediaTypes,
        }
      )
    ) {
      const { mediaAgencyTypesLabel, resolveAgencyMediaTypes } = await import(
        "@/lib/media-agency-type"
      );
      const allowed = resolveAgencyMediaTypes({
        email: agency.user?.email,
        agencyEmail: agency.email,
        primaryMediaType: agency.primaryMediaType,
        mediaTypes: agency.mediaTypes,
      });
      throw new Error(
        `This agency is set up for ${mediaAgencyTypesLabel(
          allowed.length ? allowed : agency.primaryMediaType
        )} only`
      );
    }

    const listing = await db.mediaListing.create({
      data: listingCreateData(listingData, agencyId),
    });

    return { success: true, listing };
  } catch (error) {
    console.error("Error adding media listing:", error);
    return { 
      success: false, 
      error: error.message || "Failed to add media listing" 
    };
  }
}

/**
 * Update media listing
 */
export async function updateMediaListing(listingId, listingData) {
  try {
    const existing = await db.mediaListing.findUnique({
      where: { id: listingId },
      select: { listingType: true, latitude: true, longitude: true },
    });
    if (!existing) {
      return { success: false, error: "Listing not found" };
    }

    const nextType = listingData.listingType || existing.listingType;
    const coordsSource = {
      listingType: nextType,
      latitude:
        listingData.latitude !== undefined
          ? listingData.latitude
          : existing.latitude,
      longitude:
        listingData.longitude !== undefined
          ? listingData.longitude
          : existing.longitude,
    };
    assertBillboardHasMapPin(coordsSource);
    const { lat, lng, hasCoords } = parseListingCoords(coordsSource);

    const listing = await db.mediaListing.update({
      where: { id: listingId },
      data: {
        name: listingData.name,
        network: listingData.network,
        location: listingData.location,
        ...(listingData.latitude !== undefined ||
        listingData.longitude !== undefined
          ? {
              latitude: hasCoords ? lat : null,
              longitude: hasCoords ? lng : null,
            }
          : {}),
        frequency: listingData.frequency,
        description: listingData.description,
        reach: listingData.reach,
        demographics: listingData.demographics || [],
        imageUrl: listingData.imageUrl,
        priceRange: listingData.priceRange,
        timeSlots: listingData.timeSlots || [],
        status: listingData.status,
        ...(listingData.listingType !== undefined && {
          listingType: listingData.listingType,
        }),
      },
    });

    return { success: true, listing };
  } catch (error) {
    console.error("Error updating media listing:", error);
    return { 
      success: false, 
      error: error.message || "Failed to update media listing" 
    };
  }
}

/**
 * Get a single media listing by ID (with packages when table exists)
 */
export async function getMediaListingById(id) {
  try {
    const listing = await db.mediaListing.findUnique({
      where: { id },
      include: {
        agency: {
          select: {
            id: true,
            agencyName: true,
            verificationStatus: true,
            customPackageNotes: true,
            customPackageTerms: true,
            rateCardValidFrom: true,
            rateCardValidTo: true,
          },
        },
        packages: {
          orderBy: { sortOrder: "asc" },
        },
        timeClasses: {
          orderBy: { sortOrder: "asc" },
        },
      },
    });
    if (!listing) return { success: false, error: "Listing not found" };
    return {
      success: true,
      listing: {
        ...listing,
        packages: listing.packages ?? [],
        timeClasses: listing.timeClasses ?? [],
      },
    };
  } catch (error) {
    console.error("Error fetching media listing:", error);
    return { success: false, error: error.message || "Failed to fetch listing" };
  }
}

/**
 * Add a package to a media listing
 */
export async function createMediaListingPackage(listingId, data) {
  try {
    const count = await db.mediaListingPackage.count({ where: { listingId } });
    const pkg = await db.mediaListingPackage.create({
      data: {
        listingId,
        name: data.name,
        price: Number(data.price),
        duration: data.duration || null,
        spots: data.spots != null ? Number(data.spots) : null,
        estimatedViewers: data.estimatedViewers || null,
        sortOrder: count,
      },
    });
    return { success: true, package: pkg };
  } catch (error) {
    console.error("Error creating media listing package:", error);
    return { success: false, error: error.message || "Failed to create package" };
  }
}

/**
 * Update a media listing package
 */
export async function updateMediaListingPackage(packageId, data) {
  try {
    const pkg = await db.mediaListingPackage.update({
      where: { id: packageId },
      data: {
        ...(data.name != null && { name: data.name }),
        ...(data.price != null && { price: Number(data.price) }),
        ...(data.duration !== undefined && { duration: data.duration || null }),
        ...(data.spots !== undefined && { spots: data.spots != null ? Number(data.spots) : null }),
        ...(data.estimatedViewers !== undefined && { estimatedViewers: data.estimatedViewers || null }),
        ...(data.sortOrder != null && { sortOrder: Number(data.sortOrder) }),
      },
    });
    return { success: true, package: pkg };
  } catch (error) {
    console.error("Error updating media listing package:", error);
    return { success: false, error: error.message || "Failed to update package" };
  }
}

/**
 * Delete a media listing package
 */
export async function deleteMediaListingPackage(packageId) {
  try {
    await db.mediaListingPackage.delete({ where: { id: packageId } });
    return { success: true };
  } catch (error) {
    console.error("Error deleting media listing package:", error);
    return { success: false, error: error.message || "Failed to delete package" };
  }
}

/**
 * Create a media booking/inquiry
 */
export async function createMediaBooking(bookingData) {
  try {
    const booking = await db.mediaBooking.create({
      data: {
        listingId: bookingData.listingId,
        agencyId: bookingData.agencyId,
        clientName: bookingData.clientName,
        clientEmail: bookingData.clientEmail,
        clientPhone: bookingData.clientPhone,
        packageName: bookingData.packageName,
        packagePrice: bookingData.packagePrice,
        startDate: bookingData.startDate,
        endDate: bookingData.endDate,
        duration: bookingData.duration,
        slots: bookingData.slots,
        totalAmount: bookingData.totalAmount,
        status: "PENDING",
        notes: bookingData.notes,
      },
      include: {
        listing: true,
        agency: true,
      },
    });

    return { success: true, booking };
  } catch (error) {
    console.error("Error creating media booking:", error);
    return { 
      success: false, 
      error: error.message || "Failed to create media booking" 
    };
  }
}

/**
 * Get media agency performance stats
 */
export async function getMediaAgencyStats(agencyId) {
  try {
    const agency = await db.mediaAgency.findUnique({
      where: { id: agencyId },
      include: {
        listings: {
          include: {
            bookings: true,
          },
        },
        bookings: true,
      },
    });

    if (!agency) {
      return { success: false, error: "Media agency not found" };
    }

    const totalListings = agency.listings.length;
    const activeListings = agency.listings.filter(l => l.status === "ACTIVE").length;
    const totalBookings = agency.bookings.length;
    const pendingBookings = agency.bookings.filter(b => b.status === "PENDING").length;
    const confirmedBookings = agency.bookings.filter(b => b.status === "CONFIRMED").length;
    const completedBookings = agency.bookings.filter(b => b.status === "COMPLETED").length;
    
    const totalRevenue = agency.bookings
      .filter(b => b.status === "COMPLETED" || b.status === "CONFIRMED")
      .reduce((sum, b) => sum + (b.totalAmount || 0), 0);

    return {
      success: true,
      stats: {
        totalListings,
        activeListings,
        totalBookings,
        pendingBookings,
        confirmedBookings,
        completedBookings,
        totalRevenue,
      },
    };
  } catch (error) {
    console.error("Error fetching media agency stats:", error);
    return { 
      success: false, 
      error: error.message || "Failed to fetch stats" 
    };
  }
}

