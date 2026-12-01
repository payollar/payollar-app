"use client";

import { useState } from "react";
import Link from "next/link";
import { format, formatDistanceToNowStrict, isSameDay } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  Gift,
  Banknote,
  MapPin,
  Share2,
} from "lucide-react";
import { EventProposalDialog } from "./event-proposal-dialog";
import {
  EVENT_STATUS_META,
  OPEN_PROPOSAL_STATUSES,
  PROPOSAL_STATUS_META,
  formatGhs,
} from "@/lib/events";
import { cn } from "@/lib/utils";

const ROLE_LABELS = {
  CLIENT: "Brand",
  CREATOR: "Creator",
  MEDIA_AGENCY: "Media house",
  ADMIN: "Admin",
};

const cardClass = "rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] md:p-6";

function Pill({ meta }) {
  if (!meta) return null;
  return (
    <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>
      {meta.label}
    </span>
  );
}

function formatWhen(startsAt, endsAt) {
  const start = new Date(startsAt);
  if (!endsAt) return format(start, "EEE, MMM d, yyyy · p");
  const end = new Date(endsAt);
  if (isSameDay(start, end)) return `${format(start, "EEE, MMM d, yyyy")} · ${format(start, "p")} – ${format(end, "p")}`;
  return `${format(start, "MMM d, p")} – ${format(end, "MMM d, yyyy, p")}`;
}

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-slate-900">{children}</p>
      </div>
    </div>
  );
}

function MoneyRow({ icon: Icon, tone, label, value, hint }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700">{label}</p>
          {hint ? <p className="truncate text-[11px] text-slate-400">{hint}</p> : null}
        </div>
      </div>
      <p className="shrink-0 whitespace-nowrap text-base font-semibold tabular-nums text-slate-950">{value}</p>
    </div>
  );
}

function PackageCard({ pkg, taken, state, onPropose, signInHref }) {
  const full = pkg.slots != null && taken >= pkg.slots;
  const remaining = pkg.slots != null ? Math.max(0, pkg.slots - taken) : null;
  const hasInKindText = Boolean(pkg.inKindDescription);

  let action = null;
  if (state === "organizer") {
    action = (
      <span className="inline-flex h-10 w-full items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500">
        Your event
      </span>
    );
  } else if (state === "guest") {
    action = (
      <Link
        href={signInHref}
        className="inline-flex h-10 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white hover:bg-slate-800"
      >
        Sign in to propose
      </Link>
    );
  } else if (state === "partner") {
    action = (
      <button
        type="button"
        disabled={full}
        onClick={() => onPropose(pkg)}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {full ? "Fully booked" : "Propose this package"}
        {full ? null : <ArrowRight className="h-4 w-4" />}
      </button>
    );
  } else if (state === "pending") {
    action = (
      <span className="inline-flex h-10 w-full items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500">
        Proposal in progress
      </span>
    );
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="grid md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-950">{pkg.name}</h3>
            {remaining != null ? (
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", full ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600")}>
                {full ? "Fully booked" : `${remaining} ${remaining === 1 ? "slot" : "slots"} left`}
              </span>
            ) : null}
          </div>
          {pkg.description ? <p className="mt-1.5 text-sm text-slate-500">{pkg.description}</p> : null}

          {pkg.benefits?.length ? (
            <ul className="mt-4 space-y-2">
              {pkg.benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-400">The organizer will share benefits once you send a proposal.</p>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-slate-100 bg-slate-50/70 p-5 md:border-l md:border-t-0">
          <div className="divide-y divide-slate-200/70">
            <MoneyRow icon={Banknote} tone="bg-emerald-50 text-emerald-600" label="Cash" value={formatGhs(pkg.cashAmount)} />
            <MoneyRow
              icon={Gift}
              tone="bg-violet-50 text-violet-600"
              label="In-kind (est.)"
              value={formatGhs(pkg.inKindValue)}
              hint={hasInKindText ? pkg.inKindDescription : null}
            />
          </div>
          {action}
        </div>
      </div>
    </article>
  );
}

export function EventDetail({ event, viewer, basePath = "/events", embedded = false }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState(null);

  const openProposal = viewer.proposals?.some((proposal) => OPEN_PROPOSAL_STATUSES.includes(proposal.status));
  const percent =
    event.fundingTarget && event.fundingTarget > 0
      ? Math.min(100, Math.round((event.cashRaised / event.fundingTarget) * 100))
      : null;

  const takenByPackage = event.partners.reduce((acc, partner) => {
    if (partner.packageId) acc[partner.packageId] = (acc[partner.packageId] || 0) + 1;
    return acc;
  }, {});

  const startsAt = new Date(event.startsAt);
  const isUpcoming = startsAt.getTime() > Date.now();
  const isOpen = event.status === "PUBLISHED";
  const signInHref = `/sign-in?redirect_url=/events/${event.slug}`;
  const meta = EVENT_STATUS_META[event.status];

  const packageState = viewer.isOrganizer
    ? "organizer"
    : !viewer.signedIn
      ? "guest"
      : !viewer.canPropose || !isOpen
        ? "none"
        : openProposal
          ? "pending"
          : "partner";

  const openDialog = (pkg) => {
    setSelectedPackage(pkg);
    setDialogOpen(true);
  };

  const share = async () => {
    const url = `${window.location.origin}/events/${event.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Event link copied");
      }
    } catch {
      /* share cancelled */
    }
  };

  const organizerInitial = (event.organizer?.displayName || "P").charAt(0).toUpperCase();

  return (
    <div className={embedded ? "mx-auto max-w-6xl pb-16" : "mx-auto max-w-6xl px-4 pb-16 md:px-8"}>
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-950">
        <ArrowLeft className="h-4 w-4" />
        All events
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
            <div className="relative h-56 w-full bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9] md:h-72">
              {event.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
              <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center gap-2 md:inset-x-6">
                <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-900">{event.category}</span>
                {meta && !isOpen ? <Pill meta={meta} /> : null}
                {isOpen && isUpcoming ? (
                  <span className="rounded-full bg-emerald-500/95 px-3 py-1 text-xs font-semibold text-white">
                    Starts {formatDistanceToNowStrict(startsAt, { addSuffix: true })}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="p-5 md:p-7">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950 md:text-3xl">{event.title}</h1>

              <div className="mt-5 grid gap-3 md:grid-cols-3">
                <Fact icon={CalendarDays} label="When">
                  {formatWhen(event.startsAt, event.endsAt)}
                </Fact>
                <Fact icon={MapPin} label="Where">
                  {[event.venue, event.city].filter(Boolean).join(", ")}
                </Fact>
                <Fact icon={Building2} label="Organizer">
                  {event.organizer?.displayName || "A Payollar member"}
                </Fact>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 lg:hidden">
                {isOpen ? (
                  <a href="#packages" className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800">
                    View packages
                    <ArrowRight className="h-4 w-4" />
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={share}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </button>
              </div>

              <div className="mt-7 border-t border-slate-100 pt-6">
                <h2 className="text-sm font-semibold text-slate-950">About this event</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{event.description}</p>
              </div>

              {event.targetAudience?.length ? (
                <div className="mt-6 border-t border-slate-100 pt-6">
                  <h2 className="text-sm font-semibold text-slate-950">Who it&apos;s for</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {event.targetAudience.map((segment) => (
                      <span key={segment} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {segment}
                      </span>
                    ))}
                  </div>
                  {event.audienceNote ? <p className="mt-3 text-sm leading-relaxed text-slate-600">{event.audienceNote}</p> : null}
                </div>
              ) : null}
            </div>
          </section>

          <section id="packages" className={cn(cardClass, "scroll-mt-28")}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Sponsorship packages</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Cash and in-kind value are always shown separately. In-kind value is an estimate.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {event.packages.length} {event.packages.length === 1 ? "package" : "packages"}
              </span>
            </div>

            {event.packages.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">This event has no packages yet.</p>
            ) : (
              <div className="mt-5 space-y-4">
                {event.packages.map((pkg) => (
                  <PackageCard
                    key={pkg.id}
                    pkg={pkg}
                    taken={takenByPackage[pkg.id] || 0}
                    state={packageState}
                    onPropose={openDialog}
                    signInHref={signInHref}
                  />
                ))}
              </div>
            )}

            {packageState === "partner" || packageState === "pending" ? (
              <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-slate-300 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Want something different?</p>
                  <p className="text-sm text-slate-500">Send a custom proposal with your own cash and in-kind terms.</p>
                </div>
                <button
                  type="button"
                  disabled={packageState === "pending"}
                  onClick={() => openDialog(null)}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  Custom proposal
                </button>
              </div>
            ) : null}

            {viewer.isOrganizer ? (
              <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <Pill meta={meta} />
                  <p className="text-sm text-slate-600">This is your event.</p>
                </div>
                <Link
                  href={`${basePath}/manage`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Manage proposals
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : null}
          </section>
        </div>

        <aside className={cn("space-y-5 lg:sticky lg:self-start", embedded ? "lg:top-6" : "lg:top-28")}>
          <section className={cardClass}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cash raised</p>
            <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight text-slate-950">{formatGhs(event.cashRaised)}</p>
            {event.fundingTarget ? (
              <>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-slate-950 transition-all" style={{ width: `${percent ?? 0}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">{percent ?? 0}%</span> of {formatGhs(event.fundingTarget)} target
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-slate-400">No funding target set</p>
            )}

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-700">In-kind committed</p>
                <p className="text-[11px] text-slate-400">Estimated value, not cash</p>
              </div>
              <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-950">{formatGhs(event.inKindCommitted)}</p>
            </div>

            <div className="mt-5 space-y-2.5">
              {!viewer.signedIn && isOpen ? (
                <Link href={signInHref} className="inline-flex h-11 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white hover:bg-slate-800">
                  Sign in to sponsor
                </Link>
              ) : null}
              {viewer.canPropose && isOpen ? (
                <a href="#packages" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-950 text-sm font-semibold text-white hover:bg-slate-800">
                  {openProposal ? "View your proposal" : "Become a sponsor"}
                  <ArrowRight className="h-4 w-4" />
                </a>
              ) : null}
              {viewer.isOrganizer ? (
                <Link href={`${basePath}/manage`} className="inline-flex h-11 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white hover:bg-slate-800">
                  Manage event
                </Link>
              ) : null}
              <button
                type="button"
                onClick={share}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4" />
                Share event
              </button>
            </div>
          </section>

          <section className={cardClass}>
            <h2 className="text-sm font-semibold text-slate-950">Hosted by</h2>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white">
                {organizerInitial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-950">{event.organizer?.displayName}</p>
                <p className="text-xs text-slate-500">{ROLE_LABELS[event.organizer?.role] || "Organizer"}</p>
              </div>
            </div>
          </section>

          <section className={cardClass}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950">Partners</h2>
              {event.partners.length ? <span className="text-xs text-slate-400">{event.partners.length}</span> : null}
            </div>
            {event.partners.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No partners yet. Be the first to back this event.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {event.partners.map((partner) => (
                  <li key={partner.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="truncate text-sm font-medium text-slate-900">{partner.name}</span>
                    <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      {ROLE_LABELS[partner.role] || "Partner"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {viewer.signedIn && viewer.proposals?.length ? (
            <section className={cardClass}>
              <h2 className="text-sm font-semibold text-slate-950">Your proposals</h2>
              <ul className="mt-3 space-y-3">
                {viewer.proposals.map((proposal) => (
                  <li key={proposal.id} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Pill meta={PROPOSAL_STATUS_META[proposal.status]} />
                      <span className="text-[11px] text-slate-400">{format(new Date(proposal.createdAt), "MMM d")}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      Cash {formatGhs(proposal.cashAmount)} · In-kind (est.) {formatGhs(proposal.inKindValue)}
                    </p>
                    {basePath !== "/events" ? (
                      <Link href={`/messages/event/${proposal.id}`} className="mt-2 inline-flex text-xs font-semibold text-slate-800 underline underline-offset-4">
                        Open negotiation
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Link href={`${basePath}/manage`} className="mt-3 inline-flex text-xs font-semibold text-slate-700 underline underline-offset-4">
                Review in My events
              </Link>
            </section>
          ) : null}
        </aside>
      </div>

      {viewer.canPropose ? (
        <EventProposalDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          eventId={event.id}
          eventTitle={event.title}
          pkg={selectedPackage}
        />
      ) : null}
    </div>
  );
}
