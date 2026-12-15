"use server";

import { db } from "@/lib/prisma";
import { extractAdFormatsFromRateCard } from "@/lib/rate-card-ad-formats";
import { mapRateCardToAirtimeSlots } from "@/lib/tv-airtime-slots";

const rateCardSchedulerInclude = {
  sections: {
    include: {
      tables: {
        include: {
          columns: {
            orderBy: { displayOrder: "asc" },
          },
          rows: {
            include: {
              cells: {
                include: {
                  column: true,
                },
              },
            },
            orderBy: { sortOrder: "asc" },
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { sortOrder: "asc" },
  },
};

async function loadPublishedRateCard(rateCardId) {
  if (!rateCardId) return null;
  return db.rateCard.findFirst({
    where: {
      id: rateCardId,
      isPublished: true,
    },
    include: rateCardSchedulerInclude,
  });
}

/**
 * Ad formats this published rate card actually sells (sections + Ad Type cells),
 * including station-specific custom types.
 */
export async function getRateCardAdFormats(rateCardId) {
  try {
    if (!rateCardId) {
      return { success: false, error: "Missing rate card", formats: [] };
    }

    const rateCard = await loadPublishedRateCard(rateCardId);
    if (!rateCard) {
      return { success: false, error: "Rate card not found", formats: [] };
    }

    const mediaType =
      String(rateCard.listingType || "").toUpperCase() === "RADIO"
        ? "radio"
        : "tv";
    const formats = extractAdFormatsFromRateCard(rateCard, mediaType);
    return { success: true, formats, mediaType };
  } catch (error) {
    console.error("getRateCardAdFormats:", error);
    return {
      success: false,
      error: error.message || "Failed to load ad formats",
      formats: [],
    };
  }
}

/**
 * Load all smart-table rows for a published TV rate card (including isBookable: false)
 * and map them to scheduler airtime slots.
 */
export async function getRateCardSchedulerSlots(rateCardId, selectedAdFormatId = null) {
  try {
    if (!rateCardId) {
      return { success: false, error: "Missing rate card", slots: [] };
    }

    const rateCard = await loadPublishedRateCard(rateCardId);
    if (!rateCard) {
      return { success: false, error: "Rate card not found", slots: [] };
    }

    const slots = mapRateCardToAirtimeSlots(rateCard, { selectedAdFormatId });
    return { success: true, slots };
  } catch (error) {
    console.error("getRateCardSchedulerSlots:", error);
    return {
      success: false,
      error: error.message || "Failed to load airtime slots",
      slots: [],
    };
  }
}
