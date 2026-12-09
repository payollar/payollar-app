"use server";

import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";

/**
 * Get all media bookings for the authenticated client
 */
export async function getClientMediaBookings() {
  try {
    const authResult = await getAuthUserId();

    if (!authResult || !authResult.userId) {
      return { success: false, error: "Unauthorized" };
    }

    const user = await db.user.findUnique({
      where: {
        id: authResult.userId,
        role: "CLIENT",
      },
      select: {
        email: true,
      },
    });

    if (!user || !user.email) {
      return { success: false, error: "Client not found" };
    }

    const invoiceIds = (
      await db.mediaInvoice.findMany({
        where: { clientId: authResult.userId },
        select: { id: true },
      })
    ).map((invoice) => invoice.id);

    const emailMatch = {
      equals: user.email,
      mode: "insensitive",
    };
    const rateCardWhere = {
      OR: [
        { clientEmail: emailMatch },
        ...(invoiceIds.length
          ? [{ mediaInvoiceId: { in: invoiceIds } }]
          : []),
      ],
    };

    // Get MediaBooking bookings
    const mediaBookings = await db.mediaBooking.findMany({
      where: {
        clientEmail: emailMatch,
      },
      include: {
        listing: {
          select: {
            id: true,
            name: true,
            listingType: true,
            location: true,
            imageUrl: true,
          },
        },
        agency: {
          select: {
            id: true,
            agencyName: true,
            contactName: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Get RateCardBookingItem bookings
    const rateCardBookings = await db.rateCardBookingItem.findMany({
      where: rateCardWhere,
      include: {
        rateCard: {
          select: {
            id: true,
            title: true,
            listingType: true,
            location: true,
            imageUrl: true,
          },
        },
        agency: {
          select: {
            id: true,
            agencyName: true,
            contactName: true,
          },
        },
        mediaInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
          },
        },
        row: {
          include: {
            table: {
              include: {
                section: {
                  select: {
                    title: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Transform rate card bookings to match MediaBooking format for consistent display
    const transformedRateCardBookings = rateCardBookings.map((booking) => {
      let notesMeta = null;
      try {
        notesMeta =
          booking.notes && typeof booking.notes === "string"
            ? JSON.parse(booking.notes)
            : booking.notes && typeof booking.notes === "object"
              ? booking.notes
              : null;
      } catch {
        notesMeta = null;
      }
      const source = notesMeta?.source || null;
      // Negotiate quotes stay PENDING until paid; paid planner checkouts are CONFIRMED.
      const awaitingPayment =
        booking.status === "PENDING" &&
        (source === "media_planner_cart_negotiate" || !source);

      return {
        id: booking.id,
        listingId: booking.rateCard.listingId || booking.rateCard.id,
        agencyId: booking.agencyId,
        clientName: booking.clientName,
        clientEmail: booking.clientEmail,
        clientPhone: booking.clientPhone,
        mediaCampaignName: booking.mediaCampaignName || null,
        packageName:
          booking.mediaCampaignName ||
          booking.snapshotDescription ||
          booking.row?.table?.section?.title ||
          "Rate Card Item",
        packagePrice: booking.snapshotPrice,
        startDate: booking.startDate,
        endDate: booking.endDate,
        duration: null,
        slots: booking.quantity,
        totalAmount: booking.totalAmount,
        status: booking.status,
        notes: booking.notes,
        notesMeta,
        awaitingPayment,
        canEditCampaign: awaitingPayment,
        rateCardId: booking.rateCardId,
        createdAt: booking.createdAt,
        updatedAt: booking.updatedAt,
        listing: {
          id: booking.rateCard.id,
          name: booking.rateCard.title,
          listingType: booking.rateCard.listingType || "DIGITAL",
          location: booking.rateCard.location,
          imageUrl: booking.rateCard.imageUrl,
        },
        agency: {
          id: booking.agency.id,
          agencyName: booking.agency.agencyName,
          contactName: booking.agency.contactName,
        },
        bookingType: "RATE_CARD",
        mediaInvoiceId: booking.mediaInvoiceId || booking.mediaInvoice?.id || null,
        mediaInvoiceNumber: booking.mediaInvoice?.invoiceNumber || null,
      };
    });

    // Combine both types of bookings
    const allBookings = [
      ...mediaBookings.map((b) => ({ ...b, bookingType: "MEDIA" })),
      ...transformedRateCardBookings,
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return { success: true, bookings: allBookings };
  } catch (error) {
    console.error("Error fetching client media bookings:", error);
    return { success: false, error: error.message || "Failed to fetch bookings" };
  }
}

/**
 * Get transmission certificates for client's bookings
 */
export async function getClientTransmissionCertificates() {
  try {
    const authResult = await getAuthUserId();

    if (!authResult || !authResult.userId) {
      return { success: false, error: "Unauthorized" };
    }

    const user = await db.user.findUnique({
      where: {
        id: authResult.userId,
        role: "CLIENT",
      },
      select: {
        email: true,
      },
    });

    if (!user || !user.email) {
      return { success: false, error: "Client not found" };
    }

    const invoiceIds = (
      await db.mediaInvoice.findMany({
        where: { clientId: authResult.userId },
        select: { id: true },
      })
    ).map((invoice) => invoice.id);
    const emailMatch = { equals: user.email, mode: "insensitive" };

    // Get IDs from both MediaBooking and RateCardBookingItem bookings
    const [mediaBookingIds, rateCardBookingIds] = await Promise.all([
      db.mediaBooking
        .findMany({
          where: { clientEmail: emailMatch },
          select: { id: true },
        })
        .then((bookings) => bookings.map((b) => b.id)),
      db.rateCardBookingItem
        .findMany({
          where: {
            OR: [
              { clientEmail: emailMatch },
              ...(invoiceIds.length
                ? [{ mediaInvoiceId: { in: invoiceIds } }]
                : []),
            ],
          },
          select: { id: true },
        })
        .then((bookings) => bookings.map((b) => b.id)),
    ]);

    const allBookingIds = [...mediaBookingIds, ...rateCardBookingIds];
    
    if (allBookingIds.length === 0) {
      return { success: true, certificates: [] };
    }

    // Get certificates linked to any booking (MediaBooking or RateCardBookingItem)
    const certificates = await db.transmissionCertificate.findMany({
      where: {
        bookingId: { in: allBookingIds },
      },
      include: {
        agency: {
          select: {
            agencyName: true,
          },
        },
      },
      orderBy: {
        airDate: "desc",
      },
    });

    return { success: true, certificates };
  } catch (error) {
    console.error("Error fetching client transmission certificates:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch certificates",
    };
  }
}

/**
 * Get campaign reports for client's bookings
 */
export async function getClientCampaignReports() {
  try {
    const authResult = await getAuthUserId();

    if (!authResult || !authResult.userId) {
      return { success: false, error: "Unauthorized" };
    }

    const user = await db.user.findUnique({
      where: {
        id: authResult.userId,
        role: "CLIENT",
      },
      select: {
        email: true,
      },
    });

    if (!user || !user.email) {
      return { success: false, error: "Client not found" };
    }

    const invoiceIds = (
      await db.mediaInvoice.findMany({
        where: { clientId: authResult.userId },
        select: { id: true },
      })
    ).map((invoice) => invoice.id);
    const emailMatch = { equals: user.email, mode: "insensitive" };

    // Get IDs from both MediaBooking and RateCardBookingItem bookings
    const [mediaBookingIds, rateCardBookingIds] = await Promise.all([
      db.mediaBooking
        .findMany({
          where: { clientEmail: emailMatch },
          select: { id: true },
        })
        .then((bookings) => bookings.map((b) => b.id)),
      db.rateCardBookingItem
        .findMany({
          where: {
            OR: [
              { clientEmail: emailMatch },
              ...(invoiceIds.length
                ? [{ mediaInvoiceId: { in: invoiceIds } }]
                : []),
            ],
          },
          select: { id: true },
        })
        .then((bookings) => bookings.map((b) => b.id)),
    ]);

    const allBookingIds = [...mediaBookingIds, ...rateCardBookingIds];
    
    if (allBookingIds.length === 0) {
      return { success: true, reports: [] };
    }

    // Get reports linked to any booking (MediaBooking or RateCardBookingItem)
    const reports = await db.mediaAgencyReport.findMany({
      where: {
        bookingId: { in: allBookingIds },
      },
      include: {
        agency: {
          select: {
            agencyName: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return { success: true, reports };
  } catch (error) {
    console.error("Error fetching client campaign reports:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch reports",
    };
  }
}

/**
 * Re-send a paid media invoice email to the client.
 */
export async function resendClientMediaInvoiceEmail(invoiceId) {
  try {
    const authResult = await getAuthUserId();
    if (!authResult?.userId) {
      return { success: false, error: "Unauthorized" };
    }
    if (!invoiceId) {
      return { success: false, error: "Invoice id is required" };
    }

    const invoice = await db.mediaInvoice.findFirst({
      where: {
        id: invoiceId,
        clientId: authResult.userId,
      },
      include: {
        agency: {
          select: {
            id: true,
            agencyName: true,
          },
        },
      },
    });

    if (!invoice) {
      return { success: false, error: "Invoice not found" };
    }

    const account = await db.user.findUnique({
      where: { id: authResult.userId },
      select: { email: true, name: true },
    });
    const receiptEmail = account?.email || invoice.clientEmail;
    if (receiptEmail && receiptEmail !== invoice.clientEmail) {
      await db.mediaInvoice.update({
        where: { id: invoice.id },
        data: { clientEmail: receiptEmail },
      });
    }

    const { sendMediaInvoiceEmail } = await import("@/lib/email");
    const emailed = await sendMediaInvoiceEmail({
      ...invoice,
      clientEmail: receiptEmail,
      clientName: invoice.clientName || account?.name || "",
    });
    if (!emailed?.success) {
      return {
        success: false,
        error:
          emailed?.error ||
          "Email provider rejected the receipt. Check Resend domain verification.",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Error resending media invoice email:", error);
    return {
      success: false,
      error: error.message || "Failed to resend invoice email",
    };
  }
}

/**
 * Paid media invoices/receipts for the authenticated client
 */
export async function getClientMediaInvoices() {
  try {
    const authResult = await getAuthUserId();
    if (!authResult?.userId) {
      return { success: false, error: "Unauthorized", invoices: [] };
    }

    const invoices = await db.mediaInvoice.findMany({
      where: { clientId: authResult.userId },
      include: {
        agency: {
          select: {
            id: true,
            agencyName: true,
          },
        },
        bookingItems: {
          select: {
            id: true,
            status: true,
            mediaCampaignName: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return { success: true, invoices };
  } catch (error) {
    console.error("Error fetching client media invoices:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch invoices",
      invoices: [],
    };
  }
}

/**
 * Single media campaign detail for the authenticated client.
 * bookingType: MEDIA | RATE_CARD
 */
export async function getClientMediaCampaignDetail(bookingType, id) {
  try {
    const authResult = await getAuthUserId();
    if (!authResult?.userId) {
      return { success: false, error: "Unauthorized" };
    }

    const user = await db.user.findUnique({
      where: { id: authResult.userId, role: "CLIENT" },
      select: { email: true },
    });
    if (!user?.email) {
      return { success: false, error: "Client not found" };
    }

    const type = String(bookingType || "").toUpperCase();
    const emailMatch = { equals: user.email, mode: "insensitive" };
    const invoiceIds = (
      await db.mediaInvoice.findMany({
        where: { clientId: authResult.userId },
        select: { id: true },
      })
    ).map((invoice) => invoice.id);

    const { groupRateCardRequests } = await import("@/lib/media-booking-groups");
    const { getClientMediaCampaignAssets } = await import(
      "@/actions/media-campaign-assets"
    );

    let booking = null;
    let siblingBookings = [];
    let requestTotal = null;
    let campaignLabel = null;
    let bookingTypeNorm = null;

    if (type === "MEDIA" || type === "MEDIA_BOOKING") {
      bookingTypeNorm = "MEDIA";
      booking = await db.mediaBooking.findFirst({
        where: { id, clientEmail: emailMatch },
        include: {
          listing: {
            select: {
              id: true,
              name: true,
              listingType: true,
              location: true,
              imageUrl: true,
            },
          },
          agency: {
            select: {
              id: true,
              agencyName: true,
              contactName: true,
            },
          },
        },
      });
      if (!booking) return { success: false, error: "Not found" };
      siblingBookings = [booking];
      requestTotal = booking.totalAmount;
      campaignLabel = booking.packageName || booking.listing?.name || null;
    } else if (type === "RATE_CARD" || type === "RATE_CARD_BOOKING") {
      bookingTypeNorm = "RATE_CARD";
      const rateCardInclude = {
        rateCard: {
          select: {
            id: true,
            title: true,
            listingType: true,
            location: true,
            imageUrl: true,
          },
        },
        agency: {
          select: {
            id: true,
            agencyName: true,
            contactName: true,
          },
        },
        mediaInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            amount: true,
            currency: true,
            status: true,
            paidAt: true,
          },
        },
        row: {
          include: {
            table: {
              include: {
                section: { select: { title: true } },
              },
            },
          },
        },
      };

      booking = await db.rateCardBookingItem.findFirst({
        where: {
          id,
          OR: [
            { clientEmail: emailMatch },
            ...(invoiceIds.length
              ? [{ mediaInvoiceId: { in: invoiceIds } }]
              : []),
          ],
        },
        include: rateCardInclude,
      });
      if (!booking) return { success: false, error: "Not found" };

      let candidates = [];
      if (booking.mediaInvoiceId) {
        candidates = await db.rateCardBookingItem.findMany({
          where: {
            mediaInvoiceId: booking.mediaInvoiceId,
            OR: [
              { clientEmail: emailMatch },
              { mediaInvoiceId: { in: invoiceIds } },
            ],
          },
          include: rateCardInclude,
          orderBy: { createdAt: "asc" },
        });
      } else {
        candidates = await db.rateCardBookingItem.findMany({
          where: {
            clientEmail: emailMatch,
            rateCardId: booking.rateCardId,
            status: booking.status,
          },
          include: rateCardInclude,
          orderBy: { createdAt: "desc" },
          take: 40,
        });
        const grouped = groupRateCardRequests(candidates);
        const match =
          grouped.find((group) =>
            group.items.some((item) => item.id === booking.id)
          ) || null;
        candidates = match?.items || [booking];
      }

      siblingBookings = candidates.length ? candidates : [booking];
      const groupTotal = siblingBookings.reduce(
        (sum, item) => sum + (Number(item.totalAmount) || 0),
        0
      );
      requestTotal =
        booking.mediaInvoice?.amount != null
          ? booking.mediaInvoice.amount
          : groupTotal;
      campaignLabel =
        booking.mediaCampaignName ||
        siblingBookings.find((item) => item.mediaCampaignName)
          ?.mediaCampaignName ||
        booking.rateCard?.title ||
        null;
    } else {
      return { success: false, error: "Invalid booking type" };
    }

    const siblingIds = siblingBookings.map((item) => item.id);
    const [
      assetsResult,
      certificatesResult,
      reportsResult,
    ] = await Promise.all([
      getClientMediaCampaignAssets(),
      getClientTransmissionCertificates(),
      getClientCampaignReports(),
    ]);
    const assets = (assetsResult.success ? assetsResult.assets : []).filter(
      (asset) =>
        asset.bookingType === bookingTypeNorm &&
        siblingIds.includes(asset.bookingId)
    );
    const certificates = (
      certificatesResult.success ? certificatesResult.certificates : []
    ).filter((cert) => siblingIds.includes(cert.bookingId));
    const reports = (reportsResult.success ? reportsResult.reports : []).filter(
      (report) => siblingIds.includes(report.bookingId)
    );

    let notesMeta = null;
    try {
      notesMeta =
        booking.notes && typeof booking.notes === "string"
          ? JSON.parse(booking.notes)
          : booking.notes && typeof booking.notes === "object"
            ? booking.notes
            : null;
    } catch {
      notesMeta = null;
    }
    const source = notesMeta?.source || null;
    const awaitingPayment =
      booking.status === "PENDING" &&
      (bookingTypeNorm === "MEDIA" ||
        source === "media_planner_cart_negotiate" ||
        !source);

    const toNumber = (value) =>
      value == null || value === "" ? null : Number(value);

    const serialize = (item) => ({
      ...item,
      totalAmount: toNumber(item.totalAmount),
      packagePrice: toNumber(item.packagePrice),
      snapshotPrice: toNumber(item.snapshotPrice),
      quantity: toNumber(item.quantity) ?? item.quantity ?? null,
      slots: toNumber(item.slots) ?? item.slots ?? null,
      startDate: item.startDate ? new Date(item.startDate).toISOString() : null,
      endDate: item.endDate ? new Date(item.endDate).toISOString() : null,
      createdAt: item.createdAt
        ? new Date(item.createdAt).toISOString()
        : null,
      updatedAt: item.updatedAt
        ? new Date(item.updatedAt).toISOString()
        : null,
      paidAt: item.paidAt ? new Date(item.paidAt).toISOString() : null,
      mediaInvoice: item.mediaInvoice
        ? {
            ...item.mediaInvoice,
            amount: toNumber(item.mediaInvoice.amount),
            paidAt: item.mediaInvoice.paidAt
              ? new Date(item.mediaInvoice.paidAt).toISOString()
              : null,
          }
        : null,
    });

    const primary = serialize(booking);
    const listing =
      bookingTypeNorm === "RATE_CARD"
        ? {
            id: booking.rateCard?.id,
            name: booking.rateCard?.title,
            listingType: booking.rateCard?.listingType || "DIGITAL",
            location: booking.rateCard?.location,
            imageUrl: booking.rateCard?.imageUrl,
          }
        : booking.listing;

    return {
      success: true,
      bookingType: bookingTypeNorm,
      booking: {
        ...primary,
        listing,
        mediaCampaignName: booking.mediaCampaignName || null,
        packageName:
          booking.mediaCampaignName ||
          booking.packageName ||
          booking.snapshotDescription ||
          listing?.name ||
          null,
        slots: booking.slots ?? booking.quantity ?? null,
        quantity: booking.quantity ?? booking.slots ?? null,
        rateCardId: booking.rateCardId || booking.rateCard?.id || null,
        notesMeta,
        awaitingPayment,
        canEditCampaign: awaitingPayment && bookingTypeNorm === "RATE_CARD",
        mediaInvoiceId:
          booking.mediaInvoiceId || booking.mediaInvoice?.id || null,
        mediaInvoiceNumber: booking.mediaInvoice?.invoiceNumber || null,
        snapshotDescription: booking.snapshotDescription || null,
        snapshotPrice: booking.snapshotPrice ?? null,
        row: booking.row || null,
        rateCard: booking.rateCard || null,
      },
      siblingBookings: siblingBookings.map(serialize),
      campaignLabel,
      requestTotal,
      assets,
      certificates,
      reports,
      negotiateHref:
        booking.status === "PENDING" && !booking.mediaInvoiceId
          ? `/client/media/negotiate/start/${
              bookingTypeNorm === "RATE_CARD"
                ? "RATE_CARD_BOOKING"
                : "MEDIA_BOOKING"
            }/${booking.id}`
          : null,
    };
  } catch (error) {
    console.error("Error fetching client media campaign detail:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch campaign",
    };
  }
}

/**
 * Get all client media library data (bookings, certificates, reports, invoices, assets)
 */
export async function getClientMediaLibrary() {
  try {
    const { getClientMediaCampaignAssets } = await import(
      "@/actions/media-campaign-assets"
    );
    const [
      bookingsResult,
      certificatesResult,
      reportsResult,
      invoicesResult,
      assetsResult,
    ] = await Promise.all([
      getClientMediaBookings(),
      getClientTransmissionCertificates(),
      getClientCampaignReports(),
      getClientMediaInvoices(),
      getClientMediaCampaignAssets(),
    ]);

    return {
      success: true,
      bookings: bookingsResult.success ? bookingsResult.bookings : [],
      certificates: certificatesResult.success
        ? certificatesResult.certificates
        : [],
      reports: reportsResult.success ? reportsResult.reports : [],
      invoices: invoicesResult.success ? invoicesResult.invoices : [],
      assets: assetsResult.success ? assetsResult.assets : [],
    };
  } catch (error) {
    console.error("Error fetching client media library:", error);
    return {
      success: false,
      error: error.message || "Failed to fetch media library",
      bookings: [],
      certificates: [],
      reports: [],
      invoices: [],
      assets: [],
    };
  }
}
