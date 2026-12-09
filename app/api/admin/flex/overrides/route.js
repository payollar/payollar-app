import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { requireFlexAdmin } from "@/lib/flex/admin-guard";
import { normalizePartnerSettings, settingsScopeKey } from "@/lib/flex/partner-settings";

const CATEGORIES = ["NEW", "VERIFIED", "TRUSTED", "PREMIUM", "ENTERPRISE"];

export async function POST(request) {
  try {
    const admin = await requireFlexAdmin();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json();

    if (body.kind === "client") return saveClient(admin, body);
    if (body.kind === "partner") return savePartner(admin, body);
    return NextResponse.json({ error: "Choose a client restriction or a partner override" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not save the override" }, { status: error.status || 400 });
  }
}

async function saveClient(admin, body) {
  const client = await db.user.findFirst({
    where: body.clientId
      ? { id: String(body.clientId), role: "CLIENT" }
      : { email: { equals: String(body.email || "").trim(), mode: "insensitive" }, role: "CLIENT" },
    select: { id: true, email: true, name: true },
  });
  if (!client) return NextResponse.json({ error: "Client was not found" }, { status: 404 });
  const category = body.category && CATEGORIES.includes(body.category) ? body.category : null;
  const saved = await db.flexClientRestriction.upsert({
    where: { clientId: client.id },
    create: {
      clientId: client.id,
      flexBlocked: Boolean(body.flexBlocked),
      category,
      note: body.note ? String(body.note).slice(0, 500) : null,
    },
    update: {
      flexBlocked: Boolean(body.flexBlocked),
      category,
      note: body.note ? String(body.note).slice(0, 500) : null,
    },
  });
  await db.flexAuditLog.create({
    data: {
      actorId: admin.userId,
      action: "CLIENT_RESTRICTION",
      meta: { clientId: client.id, flexBlocked: saved.flexBlocked, category: saved.category },
    },
  });
  return NextResponse.json({ client, restriction: saved });
}

async function savePartner(admin, body) {
  const settings = normalizePartnerSettings(body);
  const partner = { agencyId: body.agencyId || null, creatorId: body.creatorId || null };
  if (partner.agencyId) {
    const agency = await db.mediaAgency.findUnique({ where: { id: partner.agencyId }, select: { id: true } });
    if (!agency) return NextResponse.json({ error: "Media agency was not found" }, { status: 404 });
  } else if (partner.creatorId) {
    const creator = await db.user.findFirst({ where: { id: partner.creatorId, role: "CREATOR" }, select: { id: true } });
    if (!creator) return NextResponse.json({ error: "Creator was not found" }, { status: 404 });
  } else {
    return NextResponse.json({ error: "Choose an agency or a creator" }, { status: 400 });
  }
  if (settings.scope !== "ACCOUNT") {
    const owned = await targetOwned(partner.agencyId, settings);
    if (!owned) return NextResponse.json({ error: "That listing is not on this account" }, { status: 404 });
  }
  const scopeKey = settingsScopeKey(partner, settings);
  const saved = await db.flexPartnerSettings.upsert({
    where: { scopeKey },
    create: row(partner, settings, scopeKey),
    update: row(partner, settings, scopeKey),
  });
  await db.flexAuditLog.create({
    data: {
      actorId: admin.userId,
      action: "PARTNER_OVERRIDE",
      meta: { scopeKey, acceptsFlex: settings.acceptsFlex },
    },
  });
  return NextResponse.json({ settings: { id: saved.id, scopeKey, acceptsFlex: saved.acceptsFlex } });
}

function row(partner, settings, scopeKey) {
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

async function targetOwned(agencyId, settings) {
  if (!agencyId) return false;
  if (settings.scope === "LISTING") {
    return db.mediaListing.findFirst({ where: { id: settings.targetId, agencyId }, select: { id: true } });
  }
  if (settings.scope === "PACKAGE") {
    return db.mediaListingPackage.findFirst({
      where: { id: settings.targetId, listing: { agencyId } },
      select: { id: true },
    });
  }
  return db.rateCard.findFirst({ where: { id: settings.targetId, agencyId }, select: { id: true } });
}
