import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { isFlexPaymentsEnabled } from "@/lib/flex/config";
import { requireFlexPartner } from "@/lib/flex/partner-session";
import {
  normalizePartnerSettings,
  presentPartnerSettings,
  settingsScopeKey,
} from "@/lib/flex/partner-settings";

export async function GET() {
  const partner = await requireFlexPartner();
  if (!partner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const where = partner.agencyId ? { agencyId: partner.agencyId } : { creatorId: partner.creatorId };
  const [settings, targets] = await Promise.all([
    db.flexPartnerSettings.findMany({ where, orderBy: { updatedAt: "desc" } }),
    loadTargets(partner),
  ]);

  return NextResponse.json({
    enabled: isFlexPaymentsEnabled(),
    role: partner.role,
    account: presentPartnerSettings(settings.find((row) => row.scope === "ACCOUNT")) ,
    overrides: settings.filter((row) => row.scope !== "ACCOUNT").map(presentPartnerSettings),
    targets,
  });
}

export async function POST(request) {
  try {
    const partner = await requireFlexPartner();
    if (!partner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json();
    const settings = normalizePartnerSettings(body);
    await assertTarget(partner, settings);
    const scopeKey = settingsScopeKey(partner, settings);
    const saved = await db.flexPartnerSettings.upsert({
      where: { scopeKey },
      create: dataFor(partner, settings, scopeKey),
      update: dataFor(partner, settings, scopeKey),
    });
    await db.flexAuditLog.create({
      data: {
        actorId: partner.userId,
        action: "PARTNER_SETTINGS",
        meta: { scopeKey, acceptsFlex: settings.acceptsFlex },
      },
    });
    return NextResponse.json({ settings: presentPartnerSettings(saved) });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not save Flex settings" }, { status: error.status || 400 });
  }
}

function dataFor(partner, settings, scopeKey) {
  return {
    scopeKey,
    scope: settings.scope,
    agencyId: partner.agencyId,
    creatorId: partner.agencyId ? null : partner.creatorId,
    listingId: settings.scope === "LISTING" ? settings.targetId : null,
    packageId: settings.scope === "PACKAGE" ? settings.targetId : null,
    rateCardId: settings.scope === "RATE_CARD" ? settings.targetId : null,
    acceptsFlex: settings.acceptsFlex,
    minDepositBps: settings.minDepositBps,
    minBookingPesewas: settings.minBookingPesewas,
    maxDurationDays: settings.maxDurationDays,
    upfrontBps: settings.upfrontBps,
    allowedFrequencies: settings.allowedFrequencies,
    cancellationNote: settings.cancellationNote,
  };
}

async function assertTarget(partner, settings) {
  if (settings.scope === "ACCOUNT") return;
  if (!partner.agencyId) {
    const error = new Error("Creator Flex settings apply to the whole account");
    error.status = 400;
    throw error;
  }
  if (settings.scope === "LISTING") {
    const row = await db.mediaListing.findFirst({
      where: { id: settings.targetId, agencyId: partner.agencyId },
      select: { id: true },
    });
    if (!row) throw denied();
    return;
  }
  if (settings.scope === "PACKAGE") {
    const row = await db.mediaListingPackage.findFirst({
      where: { id: settings.targetId, listing: { agencyId: partner.agencyId } },
      select: { id: true },
    });
    if (!row) throw denied();
    return;
  }
  const row = await db.rateCard.findFirst({
    where: { id: settings.targetId, agencyId: partner.agencyId },
    select: { id: true },
  });
  if (!row) throw denied();
}

function denied() {
  const error = new Error("That listing is not on this account");
  error.status = 404;
  throw error;
}

async function loadTargets(partner) {
  if (!partner.agencyId) return { listings: [], packages: [], rateCards: [] };
  const [listings, packages, rateCards] = await Promise.all([
    db.mediaListing.findMany({
      where: { agencyId: partner.agencyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.mediaListingPackage.findMany({
      where: { listing: { agencyId: partner.agencyId } },
      select: { id: true, name: true, listing: { select: { name: true } } },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.rateCard.findMany({
      where: { agencyId: partner.agencyId },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
      take: 100,
    }),
  ]);
  return {
    listings,
    packages: packages.map((item) => ({ id: item.id, name: `${item.listing.name} · ${item.name}` })),
    rateCards: rateCards.map((item) => ({ id: item.id, name: item.title })),
  };
}
