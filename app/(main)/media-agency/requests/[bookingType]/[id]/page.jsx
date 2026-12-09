import { notFound, redirect } from "next/navigation";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import { RequestDetailView } from "../../_components/request-detail-view";
import { groupRateCardRequests } from "@/lib/media-booking-groups";

export const dynamic = "force-dynamic";

function normalizeBookingType(value) {
  const raw = String(value || "").toUpperCase();
  if (raw === "MEDIA" || raw === "MEDIA_BOOKING") return "MEDIA";
  if (raw === "RATE_CARD" || raw === "RATE_CARD_BOOKING") return "RATE_CARD";
  return null;
}

const rateCardInclude = {
  rateCard: {
    select: {
      id: true,
      title: true,
      listingType: true,
      location: true,
    },
  },
  mediaInvoice: {
    select: {
      id: true,
      clientId: true,
      invoiceNumber: true,
      amount: true,
      currency: true,
      paymentReference: true,
      paidAt: true,
      status: true,
    },
  },
  row: {
    include: {
      table: {
        include: {
          section: {
            select: { title: true },
          },
        },
      },
    },
  },
};

export default async function MediaAgencyRequestDetailPage({ params }) {
  const user = await checkUser();
  if (!user || user.role !== "MEDIA_AGENCY") {
    redirect("/");
  }

  const { bookingType: bookingTypeParam, id } = await params;
  const bookingType = normalizeBookingType(bookingTypeParam);
  if (!bookingType || !id) notFound();

  const mediaAgency = await db.mediaAgency.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!mediaAgency) {
    redirect("/media-agency/settings");
  }

  let booking = null;
  let siblingBookings = [];
  let requestTotal = null;
  let campaignLabel = null;
  let negotiateHref = null;

  if (bookingType === "MEDIA") {
    booking = await db.mediaBooking.findFirst({
      where: { id, agencyId: mediaAgency.id },
      include: { listing: true },
    });
    if (!booking) notFound();
    siblingBookings = [booking];
    requestTotal = booking.totalAmount;
    campaignLabel = booking.packageName || booking.listing?.name || null;
    negotiateHref = `/media-agency/negotiations/start/MEDIA_BOOKING/${booking.id}`;
  } else {
    booking = await db.rateCardBookingItem.findFirst({
      where: { id, agencyId: mediaAgency.id },
      include: rateCardInclude,
    });
    if (!booking) notFound();

    let candidates = [];
    if (booking.mediaInvoiceId) {
      candidates = await db.rateCardBookingItem.findMany({
        where: {
          agencyId: mediaAgency.id,
          mediaInvoiceId: booking.mediaInvoiceId,
        },
        include: rateCardInclude,
        orderBy: { createdAt: "asc" },
      });
    } else {
      candidates = await db.rateCardBookingItem.findMany({
        where: {
          agencyId: mediaAgency.id,
          clientEmail: booking.clientEmail,
          rateCardId: booking.rateCardId,
          status: booking.status,
        },
        include: rateCardInclude,
        orderBy: { createdAt: "desc" },
        take: 40,
      });
      const grouped = groupRateCardRequests(candidates);
      const match =
        grouped.find((group) => group.items.some((item) => item.id === booking.id)) ||
        null;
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
      siblingBookings.find((item) => item.mediaCampaignName)?.mediaCampaignName ||
      booking.rateCard?.title ||
      null;
    negotiateHref = `/media-agency/negotiations/start/RATE_CARD_BOOKING/${booking.id}`;
  }

  const siblingIds = siblingBookings.map((item) => item.id);
  const assets = await db.mediaCampaignAsset.findMany({
    where: {
      agencyId: mediaAgency.id,
      bookingType,
      bookingId: { in: siblingIds },
    },
    orderBy: { createdAt: "desc" },
  });

  const bookingIdsValue = siblingIds.join(",");

  const clientEmail = String(booking.clientEmail || "")
    .trim()
    .toLowerCase();
  const invoiceClientId = booking.mediaInvoice?.clientId || null;
  const clientProfile = invoiceClientId
    ? await db.user.findFirst({
        where: { id: invoiceClientId, role: "CLIENT" },
        select: { id: true, name: true, imageUrl: true },
      })
    : clientEmail
      ? await db.user.findFirst({
          where: {
            email: { equals: clientEmail, mode: "insensitive" },
            role: "CLIENT",
          },
          select: { id: true, name: true, imageUrl: true },
        })
      : null;

  return (
    <div className="min-h-full">
    <RequestDetailView
      booking={booking}
      bookingType={bookingType}
      siblingBookings={siblingBookings}
      campaignLabel={campaignLabel}
      requestTotal={requestTotal}
      assets={assets}
      negotiateHref={negotiateHref}
      bookingIdsValue={bookingIdsValue}
      clientProfile={clientProfile}
    />
    </div>
  );
}