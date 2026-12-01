/**
 * Shared event marketplace helpers. Safe to import from client and server code.
 *
 * Money rule: cash (monetary contribution) and in-kind value (estimated value of
 * products, media or services) are always stored and reported separately.
 */

/** Any signed-in user with a real role can organize, sponsor or partner. */
export const EVENT_ORGANIZER_ROLES = ["CLIENT", "CREATOR", "MEDIA_AGENCY"];
export const EVENT_PARTNER_ROLES = ["CLIENT", "CREATOR", "MEDIA_AGENCY"];

export const EVENT_CATEGORIES = [
  "Music & nightlife",
  "Festival",
  "Conference & business",
  "Sports",
  "Film & media",
  "Fashion & beauty",
  "Community & charity",
  "Tech & innovation",
  "Other",
];

export const EVENT_AUDIENCES = [
  "Gen Z & students",
  "Young professionals",
  "Families",
  "Corporate & business",
  "Music & nightlife fans",
  "Fashion & lifestyle",
  "Tech & startups",
  "Sports fans",
  "Creators & influencers",
  "Faith & community",
  "Tourists & diaspora",
  "Kids & teens",
];
export const MAX_AUDIENCES = 6;

export const EVENT_STATUS_META = {
  DRAFT: { label: "Draft", className: "border-slate-200 bg-slate-50 text-slate-600" },
  PENDING_REVIEW: { label: "Pending review", className: "border-amber-200 bg-amber-50 text-amber-700" },
  PUBLISHED: { label: "Live", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "Rejected", className: "border-rose-200 bg-rose-50 text-rose-700" },
  COMPLETED: { label: "Completed", className: "border-slate-200 bg-slate-100 text-slate-700" },
  CANCELLED: { label: "Cancelled", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

export const PROPOSAL_STATUS_META = {
  PENDING: { label: "In negotiation", className: "border-amber-200 bg-amber-50 text-amber-700" },
  COUNTERED: { label: "Counter-offer", className: "border-sky-200 bg-sky-50 text-sky-700" },
  ACCEPTED: { label: "Accepted", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  DECLINED: { label: "Declined", className: "border-rose-200 bg-rose-50 text-rose-700" },
  WITHDRAWN: { label: "Withdrawn", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

export const OPEN_PROPOSAL_STATUSES = ["PENDING", "COUNTERED"];

export const MAX_PACKAGES = 10;

/** GH₵ 1,500 / GH₵ 0 — shows an em dash for missing values, never a fake zero. */
export function formatGhs(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return `GH₵ ${number.toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
}

/**
 * Parses a money-like input.
 * Returns null when empty, NaN when invalid, otherwise a non-negative number.
 */
export function parseAmount(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return Number.NaN;
  return Math.round(number * 100) / 100;
}

export function eventSlugFromTitle(title) {
  const base = String(title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "event";
}

/** Each partner dashboard hosts its own events workspace inside its sidebar layout. */
export const EVENT_DASHBOARD_BASE = {
  CLIENT: "/client/events",
  CREATOR: "/creator/events",
  MEDIA_AGENCY: "/media-agency/events",
};

export function eventsBasePath(role) {
  return EVENT_DASHBOARD_BASE[role] || null;
}

export function eventPath(slug) {
  return `/events/${slug}`;
}

function cleanText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function parseBenefits(value) {
  if (Array.isArray(value)) {
    return value.map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 12);
  }
  return String(value || "")
    .split(/\n|,/)
    .map((item) => cleanText(item, 160))
    .filter(Boolean)
    .slice(0, 12);
}

/** Accepts an array or a JSON array string; keeps only known segments, no duplicates. */
function parseAudiences(value) {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((item) => cleanText(item, 60)))]
    .filter((item) => EVENT_AUDIENCES.includes(item))
    .slice(0, MAX_AUDIENCES);
}

export function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Parses the packages JSON sent by the event form.
 * Returns { packages } or { error }.
 */
export function parseEventPackages(raw) {
  let list;
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    return { error: "Sponsorship packages could not be read. Please try again." };
  }
  if (!Array.isArray(list) || list.length === 0) {
    return { error: "Add at least one sponsorship package" };
  }
  if (list.length > MAX_PACKAGES) {
    return { error: `You can add up to ${MAX_PACKAGES} packages` };
  }

  const packages = [];
  for (const [index, item] of list.entries()) {
    const name = cleanText(item?.name, 80);
    if (!name) return { error: `Package ${index + 1} needs a name` };

    const cashAmount = parseAmount(item?.cashAmount);
    const inKindValue = parseAmount(item?.inKindValue);
    if (Number.isNaN(cashAmount) || Number.isNaN(inKindValue)) {
      return { error: `Package "${name}" has an invalid amount` };
    }
    const inKindDescription = cleanText(item?.inKindDescription, 1000) || null;

    const hasCash = cashAmount != null && cashAmount > 0;
    const hasInKind = (inKindValue != null && inKindValue > 0) || Boolean(inKindDescription);
    if (!hasCash && !hasInKind) {
      return { error: `Package "${name}" needs a cash amount or an in-kind contribution` };
    }

    let slots = null;
    if (item?.slots !== "" && item?.slots != null) {
      const parsed = Number.parseInt(item.slots, 10);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50) {
        return { error: `Package "${name}" slots must be between 1 and 50` };
      }
      slots = parsed;
    }

    const id = cleanText(item?.id, 80) || undefined;

    packages.push({
      id,
      name,
      description: cleanText(item?.description, 500) || null,
      cashAmount: hasCash ? cashAmount : null,
      inKindDescription,
      inKindValue: inKindValue && inKindValue > 0 ? inKindValue : null,
      benefits: parseBenefits(item?.benefits),
      slots,
      sortOrder: index,
    });
  }
  return { packages };
}

/** Validates the event body. Returns { data } or { error }. */
export function validateEventFields(input, { allowPastStart = false, requireAudience = false } = {}) {
  const title = cleanText(input.title, 120);
  if (title.length < 5) return { error: "Event title must be at least 5 characters" };

  const description = cleanText(input.description, 5000);
  if (description.length < 20) return { error: "Describe the event in at least 20 characters" };

  const category = cleanText(input.category, 60);
  if (!EVENT_CATEGORIES.includes(category)) return { error: "Choose an event category" };

  const city = cleanText(input.city, 80);
  if (!city) return { error: "Enter the city where the event happens" };

  const startsAt = new Date(input.startsAt);
  if (!input.startsAt || Number.isNaN(startsAt.getTime())) {
    return { error: "Choose a start date and time" };
  }
  if (!allowPastStart && startsAt.getTime() < Date.now()) return { error: "The start date must be in the future" };

  let endsAt = null;
  if (input.endsAt) {
    endsAt = new Date(input.endsAt);
    if (Number.isNaN(endsAt.getTime())) return { error: "The end date is invalid" };
    if (endsAt.getTime() < startsAt.getTime()) return { error: "The end must be after the start" };
  }

  const fundingTarget = parseAmount(input.fundingTarget);
  if (Number.isNaN(fundingTarget)) return { error: "The funding target is invalid" };

  const imageUrl = cleanText(input.imageUrl, 500) || null;
  if (imageUrl && !isHttpUrl(imageUrl)) return { error: "The image link must start with http or https" };

  const targetAudience = parseAudiences(input.targetAudience);
  if (requireAudience && targetAudience.length === 0) {
    return { error: "Choose who the event is for" };
  }

  return {
    data: {
      title,
      description,
      category,
      city,
      venue: cleanText(input.venue, 160) || null,
      country: cleanText(input.country, 60) || "Ghana",
      startsAt,
      endsAt,
      imageUrl,
      fundingTarget: fundingTarget && fundingTarget > 0 ? fundingTarget : null,
      targetAudience,
      audienceNote: cleanText(input.audienceNote, 300) || null,
    },
  };
}

/** Validates a sponsor's proposal amounts. Returns { data } or { error }. */
export function validateProposalFields(input) {
  const cashAmount = parseAmount(input.cashAmount);
  const inKindValue = parseAmount(input.inKindValue);
  if (Number.isNaN(cashAmount) || Number.isNaN(inKindValue)) {
    return { error: "Enter valid amounts" };
  }
  const inKindDescription = cleanText(input.inKindDescription, 1000) || null;
  const message = cleanText(input.message, 1000) || null;

  const hasCash = cashAmount != null && cashAmount > 0;
  const hasInKind = (inKindValue != null && inKindValue > 0) || Boolean(inKindDescription);
  if (!hasCash && !hasInKind) {
    return { error: "Offer a cash amount, an in-kind contribution, or both" };
  }

  return {
    data: {
      cashAmount: hasCash ? cashAmount : null,
      inKindValue: inKindValue && inKindValue > 0 ? inKindValue : null,
      inKindDescription,
      message,
    },
  };
}

/** Sums money in two separate buckets. Never combines cash with in-kind. */
export function sumMoney(rows) {
  return rows.reduce(
    (acc, row) => ({
      cash: acc.cash + (Number(row.cashAmount) || 0),
      inKind: acc.inKind + (Number(row.inKindValue) || 0),
    }),
    { cash: 0, inKind: 0 }
  );
}

// ---------------------------------------------------------------------------
// Negotiation, partnerships ("orders"), deliverables and reports
// ---------------------------------------------------------------------------

/** Partnerships that count towards totals (agreed or finished, never cancelled). */
export const ACTIVE_PARTNERSHIP_STATUSES = ["AGREED", "COMPLETED"];

export const SIDE_LABELS = { ORGANIZER: "Organizer", PARTNER: "Sponsor / partner", SYSTEM: "Payollar" };

export const DELIVERABLE_STATUS_META = {
  PENDING: { label: "To do", className: "border-slate-200 bg-slate-50 text-slate-600" },
  DELIVERED: { label: "Delivered", className: "border-sky-200 bg-sky-50 text-sky-700" },
  CONFIRMED: { label: "Confirmed", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
};

export const REPORT_STATUS_META = {
  SUBMITTED: { label: "Awaiting review", className: "border-amber-200 bg-amber-50 text-amber-700" },
  APPROVED: { label: "Approved", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  REVISION_REQUESTED: { label: "Changes requested", className: "border-rose-200 bg-rose-50 text-rose-700" },
};

export const PARTNERSHIP_STATUS_META = {
  AGREED: { label: "In progress", className: "border-sky-200 bg-sky-50 text-sky-700" },
  COMPLETED: { label: "Completed", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

/** The organizer can only report once the event has started. */
export function canSubmitEventReport(startsAt, now = Date.now()) {
  const time = new Date(startsAt).getTime();
  return Number.isFinite(time) && time <= now;
}

function hasCash(partnership) {
  return Number(partnership?.cashAmount) > 0;
}

/**
 * True once the cash side of an order no longer blocks completion.
 * Escrow orders (paid through Payollar) settle when an admin releases the money.
 * Legacy orders paid directly settle when the organizer confirms receipt.
 */
export function cashSettled(partnership) {
  if (!hasCash(partnership)) return true;
  if (partnership.releasedAt) return true;
  return !partnership.paidAt && Boolean(partnership.cashReceivedAt);
}

/**
 * Timeline for a partnership "order".
 * Steps: Agreed -> Payment -> Deliverables -> Event report -> Completed.
 * Each step state is "done" | "current" | "upcoming" | "skipped".
 */
export function partnershipProgress(partnership) {
  const deliverables = partnership?.deliverables || [];
  const report = partnership?.report || null;
  const completed = partnership?.status === "COMPLETED";

  const confirmed = deliverables.filter((item) => item.status === "CONFIRMED").length;
  const delivered = deliverables.filter((item) => item.status !== "PENDING").length;

  const steps = [
    { id: "agreed", label: "Agreed", state: "done", detail: "Terms confirmed" },
    hasCash(partnership)
      ? {
          id: "payment",
          label: "Payment",
          state: partnership.paidAt || partnership.cashReceivedAt ? "done" : "upcoming",
          detail: partnership.releasedAt
            ? "Released to organizer"
            : partnership.paidAt
              ? "Held by Payollar until release"
              : partnership.cashReceivedAt
                ? "Received by organizer"
                : partnership.cashSentAt
                  ? "Sent, awaiting confirmation"
                  : "Awaiting sponsor payment",
        }
      : { id: "payment", label: "Payment", state: "skipped", detail: "No cash due" },
    deliverables.length > 0
      ? {
          id: "deliverables",
          label: "Deliverables",
          state: confirmed === deliverables.length ? "done" : "upcoming",
          detail: `${delivered}/${deliverables.length} delivered · ${confirmed} confirmed`,
        }
      : { id: "deliverables", label: "Deliverables", state: "skipped", detail: "None listed" },
    {
      id: "report",
      label: "Event report",
      state: report?.status === "APPROVED" ? "done" : "upcoming",
      detail: report
        ? report.status === "APPROVED"
          ? "Approved by sponsor"
          : report.status === "REVISION_REQUESTED"
            ? "Changes requested"
            : "Awaiting sponsor review"
        : "Sent after the event",
    },
    {
      id: "completed",
      label: "Completed",
      state: completed ? "done" : "upcoming",
      detail: completed ? "All steps finished" : "When payment and report are done",
    },
  ];

  const currentIndex = steps.findIndex((step) => step.state === "upcoming");
  if (currentIndex >= 0) steps[currentIndex] = { ...steps[currentIndex], state: "current" };

  const counted = steps.filter((step) => step.state !== "skipped");
  const done = counted.filter((step) => step.state === "done").length;
  return { steps, percent: Math.round((done / counted.length) * 100) };
}

/**
 * The next thing this viewer can do on a partnership, or null when they are waiting on the other side.
 * `side` is "ORGANIZER" or "PARTNER".
 */
export function partnershipNextAction(partnership, side) {
  if (!partnership || partnership.status !== "AGREED") return null;
  const deliverables = partnership.deliverables || [];
  const report = partnership.report || null;
  const other = side === "ORGANIZER" ? "PARTNER" : "ORGANIZER";

  if (side === "PARTNER" && hasCash(partnership) && !partnership.paidAt && !partnership.cashSentAt) {
    return "Pay through Payollar";
  }
  // Legacy orders paid directly before escrow existed.
  if (side === "ORGANIZER" && partnership.cashSentAt && !partnership.paidAt && !partnership.cashReceivedAt) {
    return "Confirm payment received";
  }

  const mineToDeliver = deliverables.filter((item) => item.party === side && item.status === "PENDING").length;
  if (mineToDeliver > 0) return `Deliver ${mineToDeliver} ${mineToDeliver === 1 ? "item" : "items"}`;

  const toConfirm = deliverables.filter((item) => item.party === other && item.status === "DELIVERED").length;
  if (toConfirm > 0) return `Confirm ${toConfirm} delivered ${toConfirm === 1 ? "item" : "items"}`;

  if (side === "ORGANIZER") {
    if ((!report || report.status === "REVISION_REQUESTED") && canSubmitEventReport(partnership.event?.startsAt)) {
      return report ? "Update the event report" : "Send the event report";
    }
  }
  if (side === "PARTNER" && report?.status === "SUBMITTED") return "Review the event report";
  return null;
}

/** Validates a report an organizer sends after the event. Returns { data } or { error }. */
export function validateReportFields(input) {
  const summary = cleanText(input.summary, 4000);
  if (summary.length < 20) return { error: "Summarize how the event went in at least 20 characters" };

  const parseCount = (value, label) => {
    if (value === null || value === undefined || String(value).trim() === "") return { value: null };
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 1_000_000_000) return { error: `${label} is not valid` };
    return { value: Math.round(number) };
  };
  const attendance = parseCount(input.attendance, "Attendance");
  if (attendance.error) return { error: attendance.error };
  const reach = parseCount(input.reach, "Reach");
  if (reach.error) return { error: reach.error };

  const links = (Array.isArray(input.proofLinks) ? input.proofLinks : String(input.proofLinks || "").split(/\n|,/))
    .map((item) => cleanText(item, 500))
    .filter(Boolean)
    .slice(0, 10);
  if (links.some((link) => !isHttpUrl(link))) return { error: "Proof links must start with http or https" };

  const images = (Array.isArray(input.proofImages) ? input.proofImages : [])
    .map((item) => cleanText(item, 500))
    .filter(Boolean)
    .slice(0, 12);
  if (images.some((link) => !isHttpUrl(link))) return { error: "One of the uploaded images is invalid" };

  return {
    data: {
      summary,
      attendance: attendance.value,
      reach: reach.value,
      highlights: cleanText(input.highlights, 2000) || null,
      proofLinks: links,
      proofImages: images,
    },
  };
}
