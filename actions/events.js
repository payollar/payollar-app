"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/prisma";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { NOTIFICATION_TYPES, notifyAdmins, notifyUser } from "@/lib/notifications";
import { buildMediaCheckoutFees } from "@/lib/media-fees";
import {
  ACTIVE_PARTNERSHIP_STATUSES,
  cashSettled,
  EVENT_DASHBOARD_BASE,
  EVENT_ORGANIZER_ROLES,
  EVENT_PARTNER_ROLES,
  OPEN_PROPOSAL_STATUSES,
  PROPOSAL_STATUS_META,
  canSubmitEventReport,
  eventPath,
  eventSlugFromTitle,
  eventsBasePath,
  formatGhs,
  isHttpUrl,
  parseAmount,
  parseEventPackages,
  partnershipNextAction,
  partnershipProgress,
  sumMoney,
  validateEventFields,
  validateProposalFields,
  validateReportFields,
} from "@/lib/events";

const organizerSelect = {
  id: true,
  name: true,
  username: true,
  imageUrl: true,
  role: true,
  mediaAgency: { select: { agencyName: true } },
};

const partnerSelect = {
  id: true,
  name: true,
  username: true,
  imageUrl: true,
  role: true,
  mediaAgency: { select: { agencyName: true } },
};

function displayName(user) {
  return user?.mediaAgency?.agencyName || user?.name || "Payollar member";
}

function revalidateEventPaths(slug) {
  revalidatePath("/events");
  revalidatePath("/events/manage");
  Object.values(EVENT_DASHBOARD_BASE).forEach((base) => revalidatePath(base));
  if (slug) revalidatePath(eventPath(slug));
}

async function getEventActor() {
  const auth = await getAuthUserId();
  if (!auth?.userId) return null;
  return db.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, name: true, role: true, mediaAgency: { select: { agencyName: true } } },
  });
}

async function requireEventActor(roles = EVENT_PARTNER_ROLES) {
  const actor = await getEventActor();
  if (!actor) throw new Error("Please sign in to continue");
  if (!roles.includes(actor.role)) {
    throw new Error("Finish setting up your account before using events");
  }
  return actor;
}

async function requireAdminActor() {
  const actor = await getEventActor();
  if (!actor || actor.role !== "ADMIN") throw new Error("Unauthorized");
  return actor;
}

const eventCardSelect = {
  id: true,
  slug: true,
  title: true,
  category: true,
  city: true,
  venue: true,
  startsAt: true,
  endsAt: true,
  imageUrl: true,
  fundingTarget: true,
  organizer: { select: organizerSelect },
  packages: {
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, cashAmount: true, inKindValue: true, slots: true },
  },
  partnerships: {
    where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } },
    select: { cashAmount: true, inKindValue: true },
  },
};

function toEventCard(event) {
  const money = sumMoney(event.partnerships);
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    category: event.category,
    city: event.city,
    venue: event.venue,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    imageUrl: event.imageUrl,
    fundingTarget: event.fundingTarget,
    organizerName: displayName(event.organizer),
    organizerRole: event.organizer?.role || null,
    packages: event.packages,
    partnerCount: event.partnerships.length,
    // Reported separately: cash raised vs in-kind value committed.
    cashRaised: money.cash,
    inKindCommitted: money.inKind,
  };
}

/** Public, upcoming, approved events for the marketplace. */
export async function listPublishedEvents() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const events = await db.event.findMany({
    where: { status: "PUBLISHED", startsAt: { gte: startOfToday } },
    orderBy: { startsAt: "asc" },
    take: 100,
    select: eventCardSelect,
  });
  return { events: events.map(toEventCard) };
}

/** One event by slug, plus the signed-in viewer's relationship to it. */
export async function getPublishedEventBySlug(slug) {
  const event = await db.event.findFirst({
    where: { slug: String(slug || ""), status: { in: ["PUBLISHED", "COMPLETED"] } },
    select: {
      ...eventCardSelect,
      description: true,
      targetAudience: true,
      audienceNote: true,
      status: true,
      publishedAt: true,
      packages: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          cashAmount: true,
          inKindDescription: true,
          inKindValue: true,
          benefits: true,
          slots: true,
        },
      },
      partnerships: {
        where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } },
        orderBy: { agreedAt: "asc" },
        select: {
          id: true,
          cashAmount: true,
          inKindValue: true,
          inKindDescription: true,
          partner: { select: partnerSelect },
          proposal: { select: { packageId: true } },
        },
      },
    },
  });
  if (!event) return null;

  const actor = await getEventActor();
  let viewer = { signedIn: false, isOrganizer: false, canPropose: false, proposals: [] };

  if (actor) {
    const isOrganizer = actor.id === event.organizer?.id;
    const proposals = await db.eventProposal.findMany({
      where: { eventId: event.id, proposerId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        status: true,
        cashAmount: true,
        inKindValue: true,
        counterCashAmount: true,
        counterInKindValue: true,
        counterMessage: true,
        packageId: true,
        createdAt: true,
      },
    });
    viewer = {
      signedIn: true,
      isOrganizer,
      canPropose: !isOrganizer && EVENT_PARTNER_ROLES.includes(actor.role),
      proposals,
    };
  }

  const money = sumMoney(event.partnerships);
  return {
    event: {
      ...toEventCard(event),
      description: event.description,
      targetAudience: event.targetAudience || [],
      audienceNote: event.audienceNote || "",
      status: event.status,
      publishedAt: event.publishedAt,
      organizer: event.organizer ? { ...event.organizer, displayName: displayName(event.organizer) } : null,
      cashRaised: money.cash,
      inKindCommitted: money.inKind,
      partners: event.partnerships.map((partnership) => ({
        id: partnership.id,
        name: displayName(partnership.partner),
        role: partnership.partner?.role || null,
        username: partnership.partner?.username || null,
        imageUrl: partnership.partner?.imageUrl || null,
        packageId: partnership.proposal?.packageId || null,
      })),
    },
    viewer,
  };
}

/** Organizer creates an event. It goes to admin review before it is published. */
export async function createEvent(formData) {
  const actor = await requireEventActor(EVENT_ORGANIZER_ROLES);

  const packageResult = parseEventPackages(formData.get("packages"));
  if (packageResult.error) throw new Error(packageResult.error);

  const fieldResult = validateEventFields({
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    city: formData.get("city"),
    venue: formData.get("venue"),
    country: formData.get("country"),
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
    imageUrl: formData.get("imageUrl"),
    fundingTarget: formData.get("fundingTarget"),
    targetAudience: formData.get("targetAudience"),
    audienceNote: formData.get("audienceNote"),
  }, { requireAudience: true });
  if (fieldResult.error) throw new Error(fieldResult.error);

  const data = fieldResult.data;
  const slug = `${eventSlugFromTitle(data.title)}-${randomBytes(3).toString("hex")}`;

  // "draft" keeps it private to the organizer. Anything else goes to admin review.
  const saveAsDraft = formData.get("intent") === "draft";
  const event = await db.event.create({
    data: {
      ...data,
      slug,
      organizerId: actor.id,
      status: saveAsDraft ? "DRAFT" : "PENDING_REVIEW",
      packages: { create: packageResult.packages.map(({ id, ...pkg }) => pkg) },
    },
    select: { id: true, slug: true, title: true, status: true },
  });

  if (!saveAsDraft) {
    await notifyAdmins({
      type: NOTIFICATION_TYPES.EVENT_REVIEW,
      title: "New event to review",
      body: `${event.title} is waiting for approval.`,
      href: "/admin?tab=events",
      actorId: actor.id,
    });
  }

  revalidateEventPaths(event.slug);
  return { success: true, slug: event.slug, status: event.status };
}

/**
 * Organizer deletes their own event. Blocked once sponsors or partners are involved,
 * because those deals and their history must stay on record.
 */
export async function deleteEvent(eventId) {
  const actor = await requireEventActor(EVENT_ORGANIZER_ROLES);
  const event = await db.event.findUnique({
    where: { id: String(eventId || "") },
    select: {
      id: true,
      slug: true,
      organizerId: true,
      _count: { select: { partnerships: true, proposals: true } },
    },
  });
  if (!event || event.organizerId !== actor.id) throw new Error("Event not found");
  if (event._count.partnerships > 0) {
    throw new Error("This event has partners, so it can't be deleted. Contact Payollar support instead.");
  }
  const openProposals = await db.eventProposal.count({
    where: { eventId: event.id, status: { in: OPEN_PROPOSAL_STATUSES } },
  });
  if (openProposals > 0) throw new Error("Close the open proposals on this event before deleting it.");

  await db.event.delete({ where: { id: event.id } });
  revalidateEventPaths(event.slug);
  return { success: true };
}

/** Admin approves or rejects an event waiting for review. */
export async function reviewEvent(eventId, decision, reason = "") {
  const admin = await requireAdminActor();

  const event = await db.event.findUnique({
    where: { id: String(eventId || "") },
    select: { id: true, slug: true, title: true, status: true, organizerId: true },
  });
  if (!event) throw new Error("Event not found");
  if (event.status !== "PENDING_REVIEW") throw new Error("This event has already been reviewed");

  const isApprove = decision === "APPROVE";
  const cleanReason = String(reason || "").trim().slice(0, 1000);
  if (!isApprove && !cleanReason) throw new Error("Add a reason so the organizer knows what to fix");

  await db.event.update({
    where: { id: event.id },
    data: isApprove
      ? {
          status: "PUBLISHED",
          publishedAt: new Date(),
          reviewedById: admin.id,
          reviewedAt: new Date(),
          rejectionReason: null,
        }
      : {
          status: "REJECTED",
          rejectionReason: cleanReason,
          reviewedById: admin.id,
          reviewedAt: new Date(),
        },
  });

  await notifyUser({
    userId: event.organizerId,
    type: NOTIFICATION_TYPES.EVENT_STATUS,
    title: isApprove ? "Your event is live" : "Your event needs changes",
    body: isApprove
      ? `${event.title} is now visible to sponsors and partners.`
      : `${event.title} was not approved: ${cleanReason}`,
    href: isApprove ? eventPath(event.slug) : "/events/manage",
    actorId: admin.id,
  });

  revalidateEventPaths(event.slug);
  return { success: true };
}

/** Admin queue: every event, newest first, with the organizer who created it. */
export async function getAdminEvents() {
  await requireAdminActor();

  const events = await db.event.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
      city: true,
      startsAt: true,
      status: true,
      fundingTarget: true,
      rejectionReason: true,
      createdAt: true,
      organizer: { select: { id: true, name: true, email: true, role: true, mediaAgency: { select: { agencyName: true } } } },
      packages: { select: { id: true } },
      partnerships: { where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } }, select: { cashAmount: true, inKindValue: true } },
      proposals: { select: { status: true } },
    },
  });

  return {
    events: events.map((event) => {
      const money = sumMoney(event.partnerships);
      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        category: event.category,
        city: event.city,
        startsAt: event.startsAt,
        status: event.status,
        fundingTarget: event.fundingTarget,
        rejectionReason: event.rejectionReason,
        createdAt: event.createdAt,
        organizer: event.organizer
          ? { ...event.organizer, displayName: displayName(event.organizer) }
          : null,
        packageCount: event.packages.length,
        proposalCount: event.proposals.length,
        cashRaised: money.cash,
        inKindCommitted: money.inKind,
      };
    }),
  };
}

/** Sponsor or partner sends a proposal on a package, or a custom one. */
export async function createEventProposal(formData) {
  const actor = await requireEventActor(EVENT_PARTNER_ROLES);

  const eventId = String(formData.get("eventId") || "");
  const packageId = String(formData.get("packageId") || "") || null;

  const event = await db.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      organizerId: true,
      organizer: { select: { role: true } },
      packages: { select: { id: true, name: true, slots: true } },
    },
  });
  if (!event || event.status !== "PUBLISHED") throw new Error("This event is not open for proposals");
  if (event.organizerId === actor.id) throw new Error("You can't send a proposal to your own event");

  let pkg = null;
  if (packageId) {
    pkg = event.packages.find((item) => item.id === packageId);
    if (!pkg) throw new Error("That package is no longer available");

    if (pkg.slots) {
      const taken = await db.eventPartnership.count({
        where: { eventId: event.id, status: { in: ACTIVE_PARTNERSHIP_STATUSES }, proposal: { packageId: pkg.id } },
      });
      if (taken >= pkg.slots) throw new Error(`${pkg.name} is fully booked`);
    }
  }

  const existing = await db.eventProposal.findFirst({
    where: {
      eventId: event.id,
      proposerId: actor.id,
      status: { in: OPEN_PROPOSAL_STATUSES },
    },
    select: { id: true },
  });
  if (existing) throw new Error("You already have an open proposal for this event");

  const amounts = validateProposalFields({
    cashAmount: formData.get("cashAmount"),
    inKindValue: formData.get("inKindValue"),
    inKindDescription: formData.get("inKindDescription"),
    message: formData.get("message"),
  });
  if (amounts.error) throw new Error(amounts.error);

  const proposal = await db.eventProposal.create({
    data: {
      eventId: event.id,
      packageId: pkg?.id || null,
      proposerId: actor.id,
      ...amounts.data,
      messages: {
        create: {
          senderSide: "PARTNER",
          type: "OFFER",
          body: amounts.data.message,
          cashAmount: amounts.data.cashAmount,
          inKindValue: amounts.data.inKindValue,
          inKindDescription: amounts.data.inKindDescription,
        },
      },
    },
    select: { id: true },
  });

  await notifyUser({
    userId: event.organizerId,
    type: NOTIFICATION_TYPES.EVENT_PROPOSAL,
    title: "New sponsorship proposal",
    body: `${displayName(actor)} sent a proposal for ${event.title}.`,
    href: `/messages/event/${proposal.id}`,
    actorId: actor.id,
  });

  revalidateEventPaths(event.slug);
  return { success: true, proposalId: proposal.id };
}

/* ---------------------------------------------------------------------------
 * Negotiation thread
 * -------------------------------------------------------------------------*/

const proposalInclude = {
  event: {
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      startsAt: true,
      organizerId: true,
      organizer: { select: { id: true, name: true, role: true, mediaAgency: { select: { agencyName: true } } } },
      packages: { select: { id: true, name: true, slots: true } },
    },
  },
  proposer: { select: partnerSelect },
  package: { select: { id: true, name: true, benefits: true } },
};

function clean(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

/** Dashboard path for a role, so notifications open the right workspace. */
function roleHref(role, path) {
  return `${eventsBasePath(role) || "/events"}${path}`;
}

async function loadProposalForActor(proposalId) {
  const actor = await requireEventActor(EVENT_PARTNER_ROLES);
  const proposal = await db.eventProposal.findUnique({
    where: { id: String(proposalId || "") },
    include: proposalInclude,
  });
  if (!proposal) throw new Error("Proposal not found");

  const side = proposal.event.organizerId === actor.id ? "ORGANIZER" : proposal.proposerId === actor.id ? "PARTNER" : null;
  if (!side) throw new Error("Unauthorized");
  return { actor, proposal, side };
}

function proposalCounterpart(proposal, side) {
  return side === "ORGANIZER"
    ? { userId: proposal.proposerId, role: proposal.proposer.role, name: displayName(proposal.proposer) }
    : { userId: proposal.event.organizerId, role: proposal.event.organizer?.role, name: displayName(proposal.event.organizer) };
}

/** Deliverables created from an accepted deal: package benefits (organizer) and in-kind lines (partner). */
function buildDeliverables(proposal) {
  const organizerItems = (proposal.package?.benefits || []).slice(0, 20).map((benefit, index) => ({
    party: "ORGANIZER",
    title: clean(benefit, 160),
    sortOrder: index,
  }));
  const partnerItems = String(proposal.inKindDescription || "")
    .split("\n")
    .map((line) => clean(line, 160))
    .filter(Boolean)
    .slice(0, 20)
    .map((line, index) => ({ party: "PARTNER", title: line, sortOrder: 100 + index }));
  return [...organizerItems, ...partnerItems].filter((item) => item.title);
}

/** Thread, terms and turn for one proposal. Used by the proposal page. */
export async function getEventProposalThread(proposalId) {
  const { proposal, side } = await loadProposalForActor(proposalId);
  const [messages, partnership] = await Promise.all([
    db.eventProposalMessage.findMany({
      where: { proposalId: proposal.id },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: {
        id: true,
        senderSide: true,
        type: true,
        body: true,
        cashAmount: true,
        inKindValue: true,
        inKindDescription: true,
        createdAt: true,
      },
    }),
    db.eventPartnership.findUnique({ where: { proposalId: proposal.id }, select: { id: true } }),
  ]);
  const open = OPEN_PROPOSAL_STATUSES.includes(proposal.status);

  return {
    side,
    open,
    isMyTurn: open && proposal.lastOfferBy !== side,
    partnershipId: partnership?.id || null,
    counterpart: proposalCounterpart(proposal, side),
    organizerName: displayName(proposal.event.organizer),
    partnerName: displayName(proposal.proposer),
    proposal: {
      id: proposal.id,
      status: proposal.status,
      lastOfferBy: proposal.lastOfferBy,
      cashAmount: proposal.cashAmount,
      inKindValue: proposal.inKindValue,
      inKindDescription: proposal.inKindDescription,
      message: proposal.message,
      createdAt: proposal.createdAt,
      packageName: proposal.package?.name || null,
      benefits: proposal.package?.benefits || [],
      event: {
        id: proposal.event.id,
        slug: proposal.event.slug,
        title: proposal.event.title,
        status: proposal.event.status,
        startsAt: proposal.event.startsAt,
      },
    },
    messages,
  };
}

/**
 * Negotiation actions on a proposal.
 * MESSAGE  - either side writes a note (any time the proposal is open)
 * OFFER    - either side sends new terms; only when the other side made the last offer
 * ACCEPT   - the side that did not make the last offer agrees; creates a partnership
 * DECLINE  - organizer declines, or sponsor withdraws
 */
export async function respondToEventProposal(proposalId, action, formData = null) {
  const { actor, proposal, side } = await loadProposalForActor(proposalId);
  if (!["MESSAGE", "OFFER", "ACCEPT", "DECLINE"].includes(action)) throw new Error("Unknown action");
  if (!OPEN_PROPOSAL_STATUSES.includes(proposal.status)) throw new Error("This proposal is already closed");

  const other = proposalCounterpart(proposal, side);
  const get = (key) => formData?.get(key) ?? null;
  // Negotiations live in Messages, so every proposal notification links there.
  const threadHref = `/messages/event/${proposal.id}`;
  const notifyOther = (type, title, body, href = threadHref) =>
    notifyUser({
      userId: other.userId,
      type,
      title,
      body,
      href,
      actorId: actor.id,
    });

  let partnershipId = null;

  if (action === "MESSAGE") {
    const body = clean(get("body"), 2000);
    if (!body) throw new Error("Write a message first");
    await db.eventProposalMessage.create({
      data: { proposalId: proposal.id, senderSide: side, type: "TEXT", body },
    });
    await notifyOther(NOTIFICATION_TYPES.EVENT_PROPOSAL_UPDATE, "New message", `${displayName(actor)} messaged you about ${proposal.event.title}.`);
  }

  if (action === "OFFER") {
    if (proposal.lastOfferBy === side) throw new Error("Wait for the other side to respond to your last offer");

    const terms = validateProposalFields({
      cashAmount: get("cashAmount"),
      inKindValue: get("inKindValue"),
      inKindDescription: get("inKindDescription"),
      message: get("message"),
    });
    if (terms.error) throw new Error(terms.error);
    const { cashAmount, inKindValue, inKindDescription, message } = terms.data;

    await db.$transaction([
      db.eventProposal.update({
        where: { id: proposal.id },
        data: { cashAmount, inKindValue, inKindDescription, lastOfferBy: side },
      }),
      db.eventProposalMessage.create({
        data: { proposalId: proposal.id, senderSide: side, type: "COUNTER", body: message, cashAmount, inKindValue, inKindDescription },
      }),
    ]);
    await notifyOther(
      NOTIFICATION_TYPES.EVENT_PROPOSAL_UPDATE,
      "New offer to review",
      `${displayName(actor)} sent new terms for ${proposal.event.title}.`
    );
  }

  if (action === "ACCEPT") {
    if (proposal.lastOfferBy === side) throw new Error("You can only accept an offer from the other side");
    if (proposal.event.status !== "PUBLISHED") throw new Error("This event is no longer open");

    if (proposal.packageId) {
      const pkg = proposal.event.packages.find((item) => item.id === proposal.packageId);
      if (pkg?.slots) {
        const taken = await db.eventPartnership.count({
          where: { eventId: proposal.event.id, status: { in: ACTIVE_PARTNERSHIP_STATUSES }, proposal: { packageId: pkg.id } },
        });
        if (taken >= pkg.slots) throw new Error(`${pkg.name} is fully booked`);
      }
    }

    const finalCash = proposal.cashAmount ?? 0;
    const finalInKind = proposal.inKindValue ?? 0;
    const [, , partnership] = await db.$transaction([
      db.eventProposal.update({ where: { id: proposal.id }, data: { status: "ACCEPTED" } }),
      db.eventProposalMessage.create({
        data: { proposalId: proposal.id, senderSide: side, type: "ACCEPT", body: null },
      }),
      db.eventPartnership.create({
        data: {
          eventId: proposal.event.id,
          proposalId: proposal.id,
          partnerId: proposal.proposerId,
          cashAmount: finalCash,
          inKindValue: finalInKind,
          inKindDescription: proposal.inKindDescription,
          deliverables: { create: buildDeliverables(proposal) },
        },
        select: { id: true },
      }),
    ]);
    partnershipId = partnership.id;

    await notifyOther(
      NOTIFICATION_TYPES.EVENT_PARTNERSHIP,
      "Partnership agreed",
      `${proposal.event.title} is confirmed. Open the order to track payment and delivery.`,
      roleHref(other.role, `/orders/${partnership.id}`)
    );
  }

  if (action === "DECLINE") {
    const status = side === "ORGANIZER" ? "DECLINED" : "WITHDRAWN";
    await db.$transaction([
      db.eventProposal.update({ where: { id: proposal.id }, data: { status } }),
      db.eventProposalMessage.create({
        data: { proposalId: proposal.id, senderSide: side, type: "DECLINE", body: status === "DECLINED" ? "Declined this proposal." : "Withdrew this proposal." },
      }),
    ]);
    await notifyOther(
      NOTIFICATION_TYPES.EVENT_PROPOSAL_UPDATE,
      status === "DECLINED" ? "Proposal declined" : "Proposal withdrawn",
      `${displayName(actor)} ${status === "DECLINED" ? "declined" : "withdrew"} the proposal for ${proposal.event.title}.`
    );
  }

  revalidateEventPaths(proposal.event.slug);
  return { success: true, partnershipId };
}

/* ---------------------------------------------------------------------------
 * Orders (accepted partnerships): payment, deliverables, report, completion
 * -------------------------------------------------------------------------*/

const partnershipInclude = {
  event: {
    select: {
      id: true,
      slug: true,
      title: true,
      startsAt: true,
      status: true,
      organizerId: true,
      organizer: { select: { id: true, name: true, role: true, mediaAgency: { select: { agencyName: true } } } },
    },
  },
  partner: { select: partnerSelect },
  deliverables: { orderBy: { sortOrder: "asc" } },
  report: true,
};

async function loadPartnershipForActor(partnershipId) {
  const actor = await requireEventActor(EVENT_PARTNER_ROLES);
  const partnership = await db.eventPartnership.findUnique({
    where: { id: String(partnershipId || "") },
    include: partnershipInclude,
  });
  if (!partnership) throw new Error("Order not found");

  const side = partnership.event.organizerId === actor.id ? "ORGANIZER" : partnership.partnerId === actor.id ? "PARTNER" : null;
  if (!side) throw new Error("Unauthorized");
  return { actor, partnership, side };
}

function partnershipCounterpart(partnership, side) {
  return side === "ORGANIZER"
    ? { userId: partnership.partnerId, role: partnership.partner?.role, name: displayName(partnership.partner) }
    : { userId: partnership.event.organizerId, role: partnership.event.organizer?.role, name: displayName(partnership.event.organizer) };
}

function serializePartnership(partnership, side) {
  const progress = partnershipProgress(partnership);
  const nextAction = partnershipNextAction(partnership, side);
  const report = partnership.report;
  return {
    id: partnership.id,
    proposalId: partnership.proposalId,
    status: partnership.status,
    side,
    cashAmount: partnership.cashAmount,
    inKindValue: partnership.inKindValue,
    inKindDescription: partnership.inKindDescription,
    agreedAt: partnership.agreedAt,
    completedAt: partnership.completedAt,
    cashSentAt: partnership.cashSentAt,
    cashReference: partnership.cashReference,
    cashNote: partnership.cashNote,
    cashReceivedAt: partnership.cashReceivedAt,
    paidAt: partnership.paidAt,
    releasedAt: partnership.releasedAt,
    releaseReference: partnership.releaseReference,
    platformFee: partnership.platformFee,
    processingFee: partnership.processingFee,
    // What the sponsor pays through Payollar: cash plus fees (not charged once paid).
    payAmount: partnership.cashAmount > 0 ? buildMediaCheckoutFees(partnership.cashAmount).charge : null,
    event: {
      id: partnership.event.id,
      slug: partnership.event.slug,
      title: partnership.event.title,
      startsAt: partnership.event.startsAt,
      status: partnership.event.status,
    },
    counterpart: partnershipCounterpart(partnership, side),
    deliverables: partnership.deliverables.map((item) => ({
      id: item.id,
      party: item.party,
      title: item.title,
      status: item.status,
      proofUrl: item.proofUrl,
      proofNote: item.proofNote,
      deliveredAt: item.deliveredAt,
      confirmedAt: item.confirmedAt,
    })),
    report: report
      ? {
          status: report.status,
          summary: report.summary,
          attendance: report.attendance,
          reach: report.reach,
          highlights: report.highlights,
          proofLinks: report.proofLinks,
          proofImages: report.proofImages,
          feedback: report.feedback,
          submittedAt: report.submittedAt,
          reviewedAt: report.reviewedAt,
        }
      : null,
    progress,
    nextAction,
  };
}

/** One order (accepted partnership) for the signed-in organizer or sponsor. */
export async function getEventOrder(partnershipId) {
  const { partnership, side } = await loadPartnershipForActor(partnershipId);
  return serializePartnership(partnership, side);
}

/** Marks the order completed once payment, every deliverable and the report are all done. */
async function completePartnershipIfDone(partnershipId) {
  const partnership = await db.eventPartnership.findUnique({
    where: { id: partnershipId },
    select: {
      id: true,
      status: true,
      cashAmount: true,
      cashReceivedAt: true,
      paidAt: true,
      releasedAt: true,
      eventId: true,
      event: { select: { title: true, slug: true, organizer: { select: { id: true, role: true } } } },
      partner: { select: { id: true, role: true } },
      deliverables: { select: { status: true } },
      report: { select: { status: true } },
    },
  });
  if (!partnership || partnership.status !== "AGREED") return false;

  const cashDone = cashSettled(partnership);
  const deliveriesDone = partnership.deliverables.every((item) => item.status === "CONFIRMED");
  const reportDone = partnership.report?.status === "APPROVED";
  if (!(cashDone && deliveriesDone && reportDone)) return false;

  await db.eventPartnership.update({
    where: { id: partnership.id },
    data: { status: "COMPLETED", completedAt: new Date() },
  });

  const body = `${partnership.event.title} is complete. Payment, deliverables and the event report are all done.`;
  await Promise.all([
    notifyUser({
      userId: partnership.partner.id,
      type: NOTIFICATION_TYPES.EVENT_PARTNERSHIP,
      title: "Partnership completed",
      body,
      href: roleHref(partnership.partner.role, `/orders/${partnership.id}`),
    }),
    notifyUser({
      userId: partnership.event.organizer.id,
      type: NOTIFICATION_TYPES.EVENT_PARTNERSHIP,
      title: "Partnership completed",
      body,
      href: roleHref(partnership.event.organizer.role, `/orders/${partnership.id}`),
    }),
  ]);
  return true;
}

/**
 * Cash on an order is paid through Payollar's Paystack account (see /api/paystack/initialize-event-order).
 * Only old direct-payment orders still use the organizer's confirmation step here.
 */
export async function recordEventPayment(partnershipId, action, formData = null) {
  const { actor, partnership, side } = await loadPartnershipForActor(partnershipId);
  if (partnership.status !== "AGREED") throw new Error("This order is already complete");
  const other = partnershipCounterpart(partnership, side);
  const href = roleHref(other.role, `/orders/${partnership.id}`);

  if (action === "SENT") {
    if (side !== "PARTNER") throw new Error("Only the sponsor can mark a payment as sent");
    if (!(partnership.cashAmount > 0)) throw new Error("This order has no cash payment due");
    throw new Error("Pay through Payollar so the money is held safely until the order is complete.");
  } else if (action === "RECEIVED") {
    if (side !== "ORGANIZER") throw new Error("Only the organizer can confirm a payment");
    if (partnership.paidAt) throw new Error("Payollar is holding this payment. It is released once the order is complete.");
    if (!partnership.cashSentAt) throw new Error("The sponsor has not sent payment yet");
    if (partnership.cashReceivedAt) throw new Error("Payment is already confirmed");

    await db.eventPartnership.update({ where: { id: partnership.id }, data: { cashReceivedAt: new Date() } });
    await notifyUser({
      userId: other.userId,
      type: NOTIFICATION_TYPES.EVENT_ORDER,
      title: "Payment confirmed",
      body: `${displayName(actor)} confirmed receiving payment for ${partnership.event.title}.`,
      href,
      actorId: actor.id,
    });
  } else {
    throw new Error("Unknown action");
  }

  await completePartnershipIfDone(partnership.id);
  revalidateEventPaths(partnership.event.slug);
  return { success: true };
}

/**
 * Admin pays the organizer manually (bank or mobile money), then records the transfer reference here.
 * Only released once the order's deliverables are confirmed and the report is approved.
 */
export async function releaseEventPayout(partnershipId, formData = null) {
  const admin = await requireAdminActor();
  const partnership = await db.eventPartnership.findUnique({
    where: { id: String(partnershipId || "") },
    include: {
      event: { select: { id: true, slug: true, title: true, organizer: { select: { id: true, role: true } } } },
      deliverables: { select: { status: true } },
      report: { select: { status: true } },
    },
  });
  if (!partnership) throw new Error("Order not found");
  if (partnership.status !== "AGREED") throw new Error("This order is already complete");
  if (!partnership.paidAt) throw new Error("Payollar has not received this sponsor payment yet");
  if (partnership.releasedAt) throw new Error("This payout was already released");

  const deliveriesDone = partnership.deliverables.every((item) => item.status === "CONFIRMED");
  const reportDone = partnership.report?.status === "APPROVED";
  if (!(deliveriesDone && reportDone)) {
    throw new Error("Release the payout once every deliverable is confirmed and the report is approved");
  }

  const reference = clean(formData?.get("reference"), 120);
  if (!reference) throw new Error("Enter the bank or mobile money reference for the transfer");
  const note = clean(formData?.get("note"), 500) || null;

  await db.eventPartnership.update({
    where: { id: partnership.id },
    data: { releasedAt: new Date(), releaseReference: reference, releaseNote: note, releasedById: admin.id },
  });
  await notifyUser({
    userId: partnership.event.organizer.id,
    type: NOTIFICATION_TYPES.EVENT_ORDER,
    title: "Sponsorship paid out",
    body: `${formatGhs(partnership.cashAmount)} for ${partnership.event.title} was sent to you. Reference: ${reference}.`,
    href: roleHref(partnership.event.organizer.role, `/orders/${partnership.id}`),
    actorId: admin.id,
  });

  await completePartnershipIfDone(partnership.id);
  revalidateEventPaths(partnership.event.slug);
  return { success: true };
}

/** Admin view: sponsor payments Payollar holds, and whether each is ready to release to the organizer. */
export async function listEventPayouts() {
  await requireAdminActor();
  const rows = await db.eventPartnership.findMany({
    where: { paidAt: { not: null } },
    orderBy: { paidAt: "desc" },
    take: 300,
    include: {
      event: {
        select: { title: true, organizer: { select: { name: true, mediaAgency: { select: { agencyName: true } } } } },
      },
      partner: { select: { name: true, mediaAgency: { select: { agencyName: true } } } },
      deliverables: { select: { status: true } },
      report: { select: { status: true } },
    },
  });

  return rows.map((row) => {
    const workDone = row.deliverables.every((item) => item.status === "CONFIRMED") && row.report?.status === "APPROVED";
    return {
      id: row.id,
      eventTitle: row.event.title,
      organizerName: displayName(row.event.organizer),
      partnerName: displayName(row.partner),
      status: row.status,
      cashAmount: row.cashAmount,
      platformFee: row.platformFee,
      processingFee: row.processingFee,
      paidAt: row.paidAt,
      paystackReference: row.paystackReference,
      releasedAt: row.releasedAt,
      releaseReference: row.releaseReference,
      readyToRelease: row.status === "AGREED" && !row.releasedAt && workDone,
    };
  });
}

/**
 * Deliverables. The responsible party marks an item delivered (with optional proof),
 * then the other party confirms it.
 */
export async function updateEventDeliverable(deliverableId, action, formData = null) {
  const item = await db.eventDeliverable.findUnique({
    where: { id: String(deliverableId || "") },
    select: { id: true, partnershipId: true, party: true, status: true, title: true },
  });
  if (!item) throw new Error("Deliverable not found");

  const { actor, partnership, side } = await loadPartnershipForActor(item.partnershipId);
  if (partnership.status !== "AGREED") throw new Error("This order is already complete");
  const other = partnershipCounterpart(partnership, side);
  const href = roleHref(other.role, `/orders/${partnership.id}`);

  if (action === "DELIVER") {
    if (item.party !== side) throw new Error("Only the party responsible can mark this as delivered");
    if (item.status !== "PENDING") throw new Error("This item is already marked as delivered");

    const proofUrl = clean(formData?.get("proofUrl"), 500) || null;
    if (proofUrl && !isHttpUrl(proofUrl)) throw new Error("The proof link must start with http or https");

    await db.eventDeliverable.update({
      where: { id: item.id },
      data: {
        status: "DELIVERED",
        proofUrl,
        proofNote: clean(formData?.get("proofNote"), 1000) || null,
        deliveredAt: new Date(),
      },
    });
    await notifyUser({
      userId: other.userId,
      type: NOTIFICATION_TYPES.EVENT_ORDER,
      title: "Item marked delivered",
      body: `${displayName(actor)} delivered: ${item.title}. Confirm when you have it.`,
      href,
      actorId: actor.id,
    });
  } else if (action === "CONFIRM") {
    if (item.party === side) throw new Error("The other party confirms delivery");
    if (item.status !== "DELIVERED") throw new Error("There is nothing to confirm yet");

    await db.eventDeliverable.update({
      where: { id: item.id },
      data: { status: "CONFIRMED", confirmedAt: new Date() },
    });
    await notifyUser({
      userId: other.userId,
      type: NOTIFICATION_TYPES.EVENT_ORDER,
      title: "Delivery confirmed",
      body: `${displayName(actor)} confirmed: ${item.title}.`,
      href,
      actorId: actor.id,
    });
  } else {
    throw new Error("Unknown action");
  }

  await completePartnershipIfDone(partnership.id);
  revalidateEventPaths(partnership.event.slug);
  return { success: true };
}

/** Organizer sends the post-event report once the event has started. */
export async function submitEventReport(partnershipId, formData) {
  const { actor, partnership, side } = await loadPartnershipForActor(partnershipId);
  if (side !== "ORGANIZER") throw new Error("Only the organizer can send the event report");
  if (partnership.status !== "AGREED") throw new Error("This order is already complete");
  if (!canSubmitEventReport(partnership.event.startsAt)) throw new Error("You can send the report once the event has started");
  if (partnership.report?.status === "SUBMITTED") throw new Error("Your report is waiting for the sponsor's review");
  if (partnership.report?.status === "APPROVED") throw new Error("This report is already approved");

  const result = validateReportFields({
    summary: formData?.get("summary"),
    attendance: formData?.get("attendance"),
    reach: formData?.get("reach"),
    highlights: formData?.get("highlights"),
    proofLinks: formData?.get("proofLinks"),
    proofImages: formData?.getAll?.("proofImages") || [],
  });
  if (result.error) throw new Error(result.error);

  const data = { ...result.data, status: "SUBMITTED", submittedAt: new Date(), reviewedAt: null, feedback: null };
  await db.eventReport.upsert({
    where: { partnershipId: partnership.id },
    create: { partnershipId: partnership.id, ...data },
    update: data,
  });

  await notifyUser({
    userId: partnership.partner.id,
    type: NOTIFICATION_TYPES.EVENT_ORDER,
    title: "Event report ready",
    body: `${partnership.event.title} has a report for you to review.`,
    href: roleHref(partnership.partner.role, `/orders/${partnership.id}`),
    actorId: actor.id,
  });
  revalidateEventPaths(partnership.event.slug);
  return { success: true };
}

/** Sponsor approves the report or asks for changes. */
export async function reviewEventReport(partnershipId, decision, feedback = "") {
  const { actor, partnership, side } = await loadPartnershipForActor(partnershipId);
  if (side !== "PARTNER") throw new Error("Only the sponsor can review the report");
  if (partnership.report?.status !== "SUBMITTED") throw new Error("There is no report waiting for review");

  const note = clean(feedback, 2000) || null;
  if (decision === "APPROVE") {
    await db.eventReport.update({
      where: { partnershipId: partnership.id },
      data: { status: "APPROVED", reviewedAt: new Date(), feedback: note },
    });
  } else if (decision === "REQUEST_CHANGES") {
    if (!note) throw new Error("Tell the organizer what to change");
    await db.eventReport.update({
      where: { partnershipId: partnership.id },
      data: { status: "REVISION_REQUESTED", reviewedAt: new Date(), feedback: note },
    });
  } else {
    throw new Error("Unknown decision");
  }

  const other = partnershipCounterpart(partnership, side);
  await notifyUser({
    userId: other.userId,
    type: NOTIFICATION_TYPES.EVENT_ORDER,
    title: decision === "APPROVE" ? "Report approved" : "Report needs changes",
    body: decision === "APPROVE" ? `${displayName(actor)} approved the report for ${partnership.event.title}.` : `${displayName(actor)} asked for changes: ${note}`,
    href: roleHref(other.role, `/orders/${partnership.id}`),
    actorId: actor.id,
  });

  await completePartnershipIfDone(partnership.id);
  revalidateEventPaths(partnership.event.slug);
  return { success: true };
}

/* ---------------------------------------------------------------------------
 * Editing an event after it was created
 * -------------------------------------------------------------------------*/

const EDITABLE_EVENT_STATUSES = ["DRAFT", "PENDING_REVIEW", "REJECTED", "PUBLISHED"];
/** Changing these on a live event sends it back to admin review. */
const MAJOR_EVENT_FIELDS = ["category", "city", "venue", "startsAt", "endsAt"];

function packageSignature(list) {
  return JSON.stringify(
    list.map((pkg) => ({
      name: pkg.name,
      description: pkg.description || null,
      cashAmount: pkg.cashAmount ?? null,
      inKindDescription: pkg.inKindDescription || null,
      inKindValue: pkg.inKindValue ?? null,
      benefits: pkg.benefits || [],
      slots: pkg.slots ?? null,
    }))
  );
}

/** Organizer's edit form data for an event they own. */
export async function getEventForEdit(slug) {
  const actor = await requireEventActor(EVENT_ORGANIZER_ROLES);
  const event = await db.event.findUnique({
    where: { slug: String(slug || "") },
    include: {
      packages: { orderBy: { sortOrder: "asc" } },
      partnerships: { where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } }, select: { id: true }, take: 1 },
    },
  });
  if (!event || event.organizerId !== actor.id) return null;

  return {
    id: event.id,
    slug: event.slug,
    status: event.status,
    title: event.title,
    description: event.description,
    category: event.category,
    city: event.city,
    venue: event.venue || "",
    country: event.country || "Ghana",
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    imageUrl: event.imageUrl || "",
    fundingTarget: event.fundingTarget,
    targetAudience: event.targetAudience || [],
    audienceNote: event.audienceNote || "",
    hasPartners: event.partnerships.length > 0,
    packages: event.packages.map((pkg) => ({
      id: pkg.id,
      name: pkg.name,
      description: pkg.description || "",
      cashAmount: pkg.cashAmount,
      inKindDescription: pkg.inKindDescription || "",
      inKindValue: pkg.inKindValue,
      benefits: pkg.benefits || [],
      slots: pkg.slots,
    })),
  };
}

/**
 * Organizer edits an event. Minor changes (title, description, image, target) apply straight away.
 * Major changes (date, place, category, packages) on a live event send it back to admin review.
 */
export async function updateEvent(eventId, formData) {
  const actor = await requireEventActor(EVENT_ORGANIZER_ROLES);
  const event = await db.event.findUnique({
    where: { id: String(eventId || "") },
    include: {
      packages: { orderBy: { sortOrder: "asc" } },
      partnerships: { where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } }, select: { id: true }, take: 1 },
    },
  });
  if (!event || event.organizerId !== actor.id) throw new Error("Event not found");
  if (!EDITABLE_EVENT_STATUSES.includes(event.status)) throw new Error("This event can no longer be edited");

  const packageResult = parseEventPackages(formData.get("packages"));
  if (packageResult.error) throw new Error(packageResult.error);

  const fieldResult = validateEventFields(
    {
      title: formData.get("title"),
      description: formData.get("description"),
      category: formData.get("category"),
      city: formData.get("city"),
      venue: formData.get("venue"),
      country: formData.get("country"),
      startsAt: formData.get("startsAt"),
      endsAt: formData.get("endsAt"),
      imageUrl: formData.get("imageUrl"),
      fundingTarget: formData.get("fundingTarget"),
      targetAudience: formData.get("targetAudience"),
      audienceNote: formData.get("audienceNote"),
    },
    { allowPastStart: true }
  );
  if (fieldResult.error) throw new Error(fieldResult.error);
  const data = fieldResult.data;

  const startChanged = data.startsAt.getTime() !== event.startsAt.getTime();
  if (startChanged && data.startsAt.getTime() < Date.now()) throw new Error("The start date must be in the future");

  const majorChanged = MAJOR_EVENT_FIELDS.some((key) => {
    const before = event[key] instanceof Date ? event[key].getTime() : event[key] ?? null;
    const after = data[key] instanceof Date ? data[key].getTime() : data[key] ?? null;
    return before !== after;
  });
  const packagesChanged = packageSignature(event.packages) !== packageSignature(packageResult.packages);
  if (packagesChanged && event.partnerships.length > 0) {
    throw new Error("Packages are locked because partners have already joined. Contact Payollar support to change them.");
  }

  // Drafts stay private until the organizer submits them. Live events only change status for major edits.
  const intent = formData.get("intent");
  const saveDraft = intent === "draft";
  if (saveDraft && event.status !== "DRAFT") throw new Error("Only drafts can be saved as drafts");
  const submitsDraft = event.status === "DRAFT" && !saveDraft;
  const reviewNeeded =
    event.status === "REJECTED" ||
    submitsDraft ||
    (event.status === "PUBLISHED" && (majorChanged || packagesChanged));
  const nextStatus = saveDraft ? "DRAFT" : reviewNeeded ? "PENDING_REVIEW" : event.status;

  const existingIds = new Set(event.packages.map((pkg) => pkg.id));
  const keptIds = new Set(packageResult.packages.filter((pkg) => pkg.id && existingIds.has(pkg.id)).map((pkg) => pkg.id));
  const removedIds = event.packages.filter((pkg) => !keptIds.has(pkg.id)).map((pkg) => pkg.id);

  const ops = [
    db.event.update({
      where: { id: event.id },
      data: { ...data, status: nextStatus, ...(reviewNeeded ? { rejectionReason: null } : {}) },
    }),
  ];

  if (packagesChanged) {
    if (removedIds.length) {
      ops.push(db.eventSponsorshipPackage.deleteMany({ where: { id: { in: removedIds }, eventId: event.id } }));
    }
    packageResult.packages.forEach((pkg) => {
      const { id, ...fields } = pkg;
      if (id && existingIds.has(id)) {
        ops.push(db.eventSponsorshipPackage.update({ where: { id }, data: fields }));
      } else {
        ops.push(db.eventSponsorshipPackage.create({ data: { ...fields, eventId: event.id } }));
      }
    });
  }

  await db.$transaction(ops);

  if (nextStatus === "PENDING_REVIEW" && event.status !== "PENDING_REVIEW") {
    await notifyAdmins({
      type: NOTIFICATION_TYPES.EVENT_REVIEW,
      title: event.status === "DRAFT" ? "New event to review" : "Event changes to review",
      body: event.status === "DRAFT" ? `${data.title} is waiting for approval.` : `${data.title} was edited and needs a new review.`,
      href: "/admin?tab=events",
      actorId: actor.id,
    });
  }

  revalidateEventPaths(event.slug);
  return { success: true, slug: event.slug, status: nextStatus, needsReview: nextStatus === "PENDING_REVIEW" };
}

/* ---------------------------------------------------------------------------
 * Organizer dashboard + sponsor/partner view
 * -------------------------------------------------------------------------*/

/**
 * Money totals are returned as separate cash and in-kind fields.
 * Orders are returned for both sides: sponsors on my events, and my partnerships.
 */
export async function getEventWorkspace() {
  const actor = await requireEventActor(EVENT_PARTNER_ROLES);

  const [organized, received, sent, partnershipsIn, organizerOrders] = await Promise.all([
    db.event.findMany({
      where: { organizerId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        city: true,
        startsAt: true,
        status: true,
        rejectionReason: true,
        fundingTarget: true,
        imageUrl: true,
        packages: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, cashAmount: true, inKindValue: true, slots: true } },
        partnerships: { where: { status: { in: ACTIVE_PARTNERSHIP_STATUSES } }, select: { cashAmount: true, inKindValue: true } },
        proposals: { where: { status: { in: OPEN_PROPOSAL_STATUSES } }, select: { id: true } },
      },
    }),
    db.eventProposal.findMany({
      where: { event: { organizerId: actor.id }, status: { in: OPEN_PROPOSAL_STATUSES } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        status: true,
        lastOfferBy: true,
        cashAmount: true,
        inKindValue: true,
        inKindDescription: true,
        message: true,
        createdAt: true,
        package: { select: { name: true } },
        proposer: { select: partnerSelect },
        event: { select: { id: true, slug: true, title: true } },
      },
    }),
    db.eventProposal.findMany({
      where: { proposerId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        status: true,
        lastOfferBy: true,
        cashAmount: true,
        inKindValue: true,
        inKindDescription: true,
        message: true,
        createdAt: true,
        package: { select: { name: true } },
        event: { select: { id: true, slug: true, title: true, status: true, startsAt: true } },
      },
    }),
    db.eventPartnership.findMany({
      where: { partnerId: actor.id, status: { in: ACTIVE_PARTNERSHIP_STATUSES } },
      orderBy: { agreedAt: "desc" },
      take: 100,
      include: partnershipInclude,
    }),
    db.eventPartnership.findMany({
      where: { event: { organizerId: actor.id }, status: { in: ACTIVE_PARTNERSHIP_STATUSES } },
      orderBy: { agreedAt: "desc" },
      take: 100,
      include: partnershipInclude,
    }),
  ]);

  const organizedEvents = organized.map((event) => {
    const money = sumMoney(event.partnerships);
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      category: event.category,
      city: event.city,
      startsAt: event.startsAt,
      status: event.status,
      rejectionReason: event.rejectionReason,
      imageUrl: event.imageUrl,
      fundingTarget: event.fundingTarget,
      packages: event.packages,
      partnerCount: event.partnerships.length,
      openProposalCount: event.proposals.length,
      cashRaised: money.cash,
      inKindCommitted: money.inKind,
    };
  });

  const organizerTotals = {
    cashTarget: organized.reduce((sum, event) => sum + (event.fundingTarget || 0), 0),
    ...sumMoney(organized.flatMap((event) => event.partnerships)),
  };
  const partnerTotals = sumMoney(partnershipsIn);

  return {
    organizedEvents,
    receivedProposals: received,
    sentProposals: sent,
    partnerships: partnershipsIn.map((item) => serializePartnership(item, "PARTNER")),
    organizerOrders: organizerOrders.map((item) => serializePartnership(item, "ORGANIZER")),
    totals: {
      organizer: {
        cashTarget: organizerTotals.cashTarget,
        cashRaised: organizerTotals.cash,
        inKindCommitted: organizerTotals.inKind,
      },
      partner: {
        cashCommitted: partnerTotals.cash,
        inKindContributed: partnerTotals.inKind,
      },
    },
  };
}

/** Lightweight viewer info for the events pages (never throws). */
export async function getEventViewer() {
  const actor = await getEventActor();
  if (!actor) return { signedIn: false, role: null, canOrganize: false, canPropose: false, isAdmin: false };
  return {
    signedIn: true,
    role: actor.role,
    canOrganize: EVENT_ORGANIZER_ROLES.includes(actor.role),
    canPropose: EVENT_PARTNER_ROLES.includes(actor.role),
    isAdmin: actor.role === "ADMIN",
  };
}

/**
 * Event negotiations for the Messages inbox, one chat per proposal the signed-in user is part of.
 * Shaped like booking and media chats so the inbox can list them together.
 */
export async function listEventInboxChats() {
  const actor = await getEventActor();
  if (!actor || !EVENT_PARTNER_ROLES.includes(actor.role)) return [];

  const proposals = await db.eventProposal.findMany({
    where: { OR: [{ proposerId: actor.id }, { event: { organizerId: actor.id } }] },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      status: true,
      lastOfferBy: true,
      updatedAt: true,
      proposerId: true,
      proposer: { select: partnerSelect },
      event: {
        select: {
          title: true,
          slug: true,
          organizerId: true,
          organizer: { select: organizerSelect },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { senderSide: true, type: true, body: true, createdAt: true },
      },
    },
  });

  return proposals.map((proposal) => {
    const isOrganizer = proposal.event.organizerId === actor.id;
    const mySide = isOrganizer ? "ORGANIZER" : "PARTNER";
    const other = isOrganizer ? proposal.proposer : proposal.event.organizer;
    const open = OPEN_PROPOSAL_STATUSES.includes(proposal.status);
    const myTurn = open && proposal.lastOfferBy !== mySide;
    const last = proposal.messages[0];

    const lastBody =
      last?.body ||
      (last?.type === "ACCEPT" ? "Accepted the terms" : last?.type === "COUNTER" || last?.type === "OFFER" ? "Sent new terms" : "Updated the proposal");

    return {
      threadType: "EVENT",
      proposalId: proposal.id,
      href: `/messages/event/${proposal.id}`,
      eventTitle: proposal.event.title,
      statusLabel: !open ? PROPOSAL_STATUS_META[proposal.status]?.label || "Closed" : myTurn ? "Your turn" : "Waiting",
      statusTone: myTurn ? "action" : open ? "waiting" : "closed",
      other: {
        id: other?.id,
        name: displayName(other),
        username: other?.username || null,
        imageUrl: other?.imageUrl || null,
        specialty: "Sponsorship",
      },
      lastMessage: last
        ? {
            body: lastBody,
            createdAt: last.createdAt.toISOString(),
            mine: last.senderSide === mySide,
            kind: "TEXT",
          }
        : null,
      unread: 0,
      updatedAt: proposal.updatedAt.toISOString(),
    };
  });
}
