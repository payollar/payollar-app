"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, formatDistanceToNowStrict } from "date-fns";
import { Building2, CalendarDays, Handshake, MapPin, Plus, Search, Ticket, Wallet } from "lucide-react";
import { EVENT_CATEGORIES, formatGhs } from "@/lib/events";
import { cn } from "@/lib/utils";

const ALL = "All";

/** Marketplace stat tiles are hidden for now. Flip to true to show them again. */
const SHOW_MARKETPLACE_STATS = false;

const SORTS = [
  { id: "soonest", label: "Soonest first" },
  { id: "raised", label: "Most cash raised" },
  { id: "target", label: "Biggest funding target" },
];

function fundingPercent(event) {
  if (!event.fundingTarget || event.fundingTarget <= 0) return null;
  return Math.min(100, Math.round((event.cashRaised / event.fundingTarget) * 100));
}

function lowestCashPackage(event) {
  const amounts = (event.packages || []).map((pkg) => Number(pkg.cashAmount) || 0).filter((amount) => amount > 0);
  return amounts.length ? Math.min(...amounts) : null;
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-slate-400">{label}</p>
        <p className="truncate text-lg font-semibold tabular-nums text-slate-950">{value}</p>
      </div>
    </div>
  );
}

function EventCard({ event, basePath }) {
  const percent = fundingPercent(event);
  const packageCount = event.packages?.length || 0;
  const startsAt = new Date(event.startsAt);
  const fromCash = lowestCashPackage(event);

  return (
    <Link
      href={`${basePath}/${event.slug}`}
      className="group flex flex-col overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_rgba(15,23,42,0.09)]"
    >
      <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9]">
        {event.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.imageUrl}
            alt=""
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />

        <div className="absolute left-3 top-3 flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-white text-center shadow">
          <span className="text-[10px] font-semibold uppercase leading-none text-slate-500">{format(startsAt, "MMM")}</span>
          <span className="mt-0.5 text-lg font-semibold leading-none text-slate-950">{format(startsAt, "d")}</span>
        </div>

        <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-900">
          {event.category}
        </span>
        <span className="absolute bottom-3 right-3 rounded-full bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
          {formatDistanceToNowStrict(startsAt, { addSuffix: true })}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-950">{event.title}</h3>

        <div className="mt-3 space-y-1.5 text-xs text-slate-500">
          <p className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {format(startsAt, "EEE, MMM d · p")}
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{[event.venue, event.city].filter(Boolean).join(", ")}</span>
          </p>
          <p className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{event.organizerName}</span>
          </p>
        </div>

        <div className="mt-auto pt-5">
          <div className="rounded-2xl bg-slate-50 p-3.5">
            {event.fundingTarget ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold tabular-nums text-slate-950">{formatGhs(event.cashRaised)}</p>
                  <p className="text-[11px] text-slate-400">of {formatGhs(event.fundingTarget)}</p>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-slate-950" style={{ width: `${percent ?? 0}%` }} />
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                {fromCash ? (
                  <>
                    Packages from <span className="font-semibold text-slate-950">{formatGhs(fromCash)}</span>
                  </>
                ) : (
                  "Open to sponsorship proposals"
                )}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              {packageCount} {packageCount === 1 ? "package" : "packages"}
              {event.partnerCount ? ` · ${event.partnerCount} ${event.partnerCount === 1 ? "partner" : "partners"}` : ""}
            </span>
            {event.inKindCommitted > 0 ? (
              <span className="tabular-nums text-slate-400">+ {formatGhs(event.inKindCommitted)} in-kind (est.)</span>
            ) : null}
          </div>
        </div>
      </div>
    </Link>
  );
}

export function EventsBrowse({
  events = [],
  viewer = {},
  basePath = "/client/events",
  dashboardBase = basePath,
  embedded = true,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [sort, setSort] = useState("soonest");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = events.filter((event) => {
      if (category !== ALL && event.category !== category) return false;
      if (!q) return true;
      return [event.title, event.city, event.venue, event.organizerName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    const sorted = [...list];
    if (sort === "raised") sorted.sort((a, b) => b.cashRaised - a.cashRaised);
    if (sort === "target") sorted.sort((a, b) => (b.fundingTarget || 0) - (a.fundingTarget || 0));
    if (sort === "soonest") sorted.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
    return sorted;
  }, [events, query, category, sort]);

  const stats = useMemo(
    () => ({
      count: events.length,
      cash: events.reduce((sum, event) => sum + (event.cashRaised || 0), 0),
      partners: events.reduce((sum, event) => sum + (event.partnerCount || 0), 0),
    }),
    [events]
  );

  // Only show categories that actually have events, so chips never lead to empty pages.
  const categories = useMemo(() => {
    const used = new Set(events.map((event) => event.category));
    return [ALL, ...EVENT_CATEGORIES.filter((item) => used.has(item))];
  }, [events]);

  const hasFilters = query.trim() !== "" || category !== ALL;
  const hostHref = viewer.signedIn ? `${dashboardBase}/new` : "/sign-in?redirect_url=/events";
  const hostLabel = viewer.signedIn ? "Host an event" : "Sign in to host";

  return (
    <div className={embedded ? "mx-auto max-w-6xl pb-16" : "mx-auto max-w-6xl px-4 pb-16 md:px-8"}>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Events marketplace</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 md:text-3xl">
            Sponsor and partner with events
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Back events with cash, products, media or services, or host your own and find partners.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {viewer.canOrganize ? (
            <Link
              href={`${dashboardBase}/manage`}
              className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              My events & proposals
            </Link>
          ) : null}
          <Link
            href={hostHref}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            {hostLabel}
          </Link>
        </div>
      </div>

      {SHOW_MARKETPLACE_STATS && stats.count > 0 ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <StatTile icon={Ticket} label="Live events" value={stats.count} />
          <StatTile icon={Wallet} label="Cash raised so far" value={formatGhs(stats.cash)} />
          <StatTile icon={Handshake} label="Partnerships agreed" value={stats.partners} />
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, cities or organizers"
            className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-950/5"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort events"
          className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-950/5"
        >
          {SORTS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      {categories.length > 2 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-4 text-xs font-semibold transition",
                category === item
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}

      {hasFilters && events.length > 0 ? (
        <p className="mt-4 text-xs text-slate-500">
          Showing {filtered.length} of {events.length} events
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory(ALL);
            }}
            className="ml-2 font-semibold text-slate-900 underline underline-offset-4"
          >
            Clear filters
          </button>
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Ticket className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm font-semibold text-slate-950">
            {events.length === 0 ? "No events yet" : "No events match your search"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            {events.length === 0
              ? "Approved events appear here as soon as organizers publish them. Be the first to host one."
              : "Try a different search or clear your filters."}
          </p>
          {events.length === 0 ? (
            <Link
              href={hostHref}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              {hostLabel}
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((event) => (
            <EventCard key={event.id} event={event} basePath={basePath} />
          ))}
        </div>
      )}
    </div>
  );
}
