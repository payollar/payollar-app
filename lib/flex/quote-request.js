import { db } from "@/lib/prisma";
import { resolveClientCategory } from "@/lib/flex/eligibility";
import { ensureDefaultFlexPolicy } from "@/lib/flex/policy";
import { partnerScopeKey, TRUSTED_PAID_INVOICE_COUNT } from "@/lib/flex/policy-defaults";
import { quoteFlexPlan } from "@/lib/flex/quote";

export function readDepositBps(body) {
  if (body.depositBps == null && body.depositPercent == null) return null;
  const bps =
    body.depositBps != null
      ? Number(body.depositBps)
      : Math.round(Number(body.depositPercent) * 100);
  if (!Number.isInteger(bps)) return null;
  return bps;
}

export function normalizeBookings(body) {
  const source = Array.isArray(body?.bookings)
    ? body.bookings
    : Array.isArray(body?.items)
      ? body.items
      : [];
  return source.map((item, index) => ({
    key: item.key || item.id || `booking-${index + 1}`,
    title: item.title || item.mediaCampaignName || item.rateCardTitle || "Booking",
    mediaType: String(item.mediaType || item.channel || "").toUpperCase() || null,
    agreedPesewas: Number.isInteger(item.agreedPesewas) ? item.agreedPesewas : undefined,
    agreedGhs: item.agreedGhs,
    total: item.total,
    agencyId: item.agencyId || null,
    creatorId: item.creatorId || null,
    listingId: item.listingId || null,
    packageId: item.packageId || null,
    rateCardId: item.rateCardId || null,
    startsOn: item.startsOn || item.campaignStart || null,
    endsOn: item.endsOn || item.campaignEnd || null,
    dayCount: Number.isInteger(item.dayCount) ? item.dayCount : Number(item.dayCount) || null,
    cannotPause: Boolean(item.cannotPause),
    upfrontPesewas: Number.isInteger(item.upfrontPesewas) ? item.upfrontPesewas : 0,
  }));
}

export async function prepareFlexQuote(client, body) {
  const bookings = normalizeBookings(body);
  if (bookings.length === 0) {
    throw new Error("Add at least one booking");
  }
  await attachAgencies(bookings);
  const policy = await ensureDefaultFlexPolicy();
  const settingsByScopeKey = await loadSettings(bookings);
  const restriction = await db.flexClientRestriction.findUnique({ where: { clientId: client.id } });
  const clientCategory = await loadClientCategory(client, restriction?.category || null);
  const quote = quoteFlexPlan({
    policy,
    clientCategory,
    clientBlocked: Boolean(restriction?.flexBlocked),
    frequency: body.frequency || "WEEKLY",
    depositBps: readDepositBps(body),
    preferredWeekday: body.preferredWeekday ?? null,
    startsOn: body.startsOn || bookings[0].startsOn || null,
    endsOn: body.endsOn || null,
    durationWeeks: Number.isInteger(body.durationWeeks) ? body.durationWeeks : null,
    bookings,
    settingsByScopeKey,
  });
  return { quote, policy };
}

async function attachAgencies(bookings) {
  const rateCardIds = [...new Set(bookings.map((booking) => booking.rateCardId).filter(Boolean))];
  if (rateCardIds.length === 0) return;
  const cards = await db.rateCard.findMany({
    where: { id: { in: rateCardIds } },
    select: { id: true, agencyId: true, listingType: true },
  });
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const booking of bookings) {
    const card = byId.get(booking.rateCardId);
    if (!card) continue;
    if (!booking.agencyId) booking.agencyId = card.agencyId;
    if (!booking.mediaType && card.listingType) booking.mediaType = card.listingType;
  }
}

async function loadSettings(bookings) {
  const keys = new Set();
  for (const booking of bookings) {
    if (booking.agencyId) keys.add(partnerScopeKey({ agencyId: booking.agencyId }));
    if (booking.creatorId) keys.add(partnerScopeKey({ creatorId: booking.creatorId }));
    if (booking.listingId) keys.add(partnerScopeKey({ listingId: booking.listingId }));
    if (booking.packageId) keys.add(partnerScopeKey({ packageId: booking.packageId }));
    if (booking.rateCardId) keys.add(partnerScopeKey({ rateCardId: booking.rateCardId }));
  }
  if (keys.size === 0) return {};
  const rows = await db.flexPartnerSettings.findMany({
    where: { scopeKey: { in: [...keys] } },
  });
  return Object.fromEntries(rows.map((row) => [row.scopeKey, row]));
}

async function loadClientCategory(client, adminCategory) {
  const [paidInvoiceCount, overdueInstallmentCount] = await Promise.all([
    db.mediaInvoice.count({ where: { clientId: client.id, status: "PAID" } }),
    db.flexInstallment.count({
      where: { status: "OVERDUE", plan: { clientId: client.id } },
    }),
  ]);
  return resolveClientCategory({
    verificationStatus: client.verificationStatus,
    paidInvoiceCount,
    overdueInstallmentCount,
    adminCategory,
    trustedAfter: TRUSTED_PAID_INVOICE_COUNT,
  });
}
