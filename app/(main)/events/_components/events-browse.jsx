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

/** Fallback photos from /public, used when events have no cover yet. */
const HERO_PHOTOS = {
  music: "/dj.jpeg",
  fashion: "/fashionshow.jpg",
  sports: "/sports.jpg",
  festival: "/hannah-reding-VGwE8shmye8-unsplash.jpg",
  culture: "/dancers.png",
  auto: "/carshow.JPG",
};

const CATEGORY_PHOTO = {
  "Music & nightlife": HERO_PHOTOS.music,
  "Fashion & beauty": HERO_PHOTOS.fashion,
  Sports: HERO_PHOTOS.sports,
  Festival: HERO_PHOTOS.festival,
  "Film & media": HERO_PHOTOS.culture,
};

const FALLBACK_ORDER = [HERO_PHOTOS.music, HERO_PHOTOS.fashion, HERO_PHOTOS.sports, HERO_PHOTOS.festival, HERO_PHOTOS.culture, HERO_PHOTOS.auto];

/** Tilt and lift per position, outermost cards sit lowest and tilt most. */
const FAN_POSE = [
  { rotate: -9, lift: 28 },
  { rotate: -4.5, lift: 10 },
  { rotate: 0, lift: 0 },
  { rotate: 4.5, lift: 10 },
  { rotate: 9, lift: 28 },
];

/** Five cards always: real covers first, then category photos, then the fallback set. */
function buildHeroCards(events) {
  const cards = events.slice(0, 5).map((event) => ({
    key: event.id,
    src: event.imageUrl || CATEGORY_PHOTO[event.category] || null,
    label: event.title,
    category: event.category,
  }));
  let fallbackIndex = 0;
  while (cards.length < 5) {
    cards.push({
      key: `fallback-${fallbackIndex}`,
      src: FALLBACK_ORDER[fallbackIndex % FALLBACK_ORDER.length],
      label: "Sponsor an event",
      category: "Payollar",
    });
    fallbackIndex += 1;
  }
  // Put the first (soonest) event in the centre, the strongest spot in the fan.
  const [a, b, c, d, e] = cards;
  return [d, b, a, c, e];
}

function HeroCard({ card, index }) {
  const pose = FAN_POSE[index] ?? FAN_POSE[2];
  const isCenter = index === 2;
  // Mobile shows the middle three only.
  const hiddenOnMobile = index === 0 || index === 4;

  return (
    <figure
      className={cn(
        "relative aspect-[3/4] w-[118px] shrink-0 overflow-hidden rounded-[22px] border-[3px] border-white bg-slate-900 shadow-[0_22px_48px_rgba(15,23,42,0.2)] transition duration-500 sm:w-[150px] md:w-[178px]",
        hiddenOnMobile && "hidden sm:block"
      )}
      style={{
        transform: `translateY(${pose.lift}px) rotate(${pose.rotate}deg)`,
        zIndex: 5 - Math.abs(index - 2),
      }}
    >
      {card.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.src} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9]" />
      )}
      <figcaption
        className={cn(
          "absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-3 pt-12 text-left text-white",
          !isCenter && "opacity-90"
        )}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/70">{card.category}</p>
        <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug">{card.label}</p>
      </figcaption>
    </figure>
  );
}

function EventsHero({ events, hostHref, hostLabel, canOrganize, manageHref }) {
  const cards = buildHeroCards(events);
  // Organizer names of live events make the speech-bubble tags, like handles on a feed.
  const names = [...new Set(events.map((event) => event.organizerName).filter(Boolean))].slice(0, 2);

  return (
    <section className="relative px-5 pb-6 pt-4 text-center md:px-10 md:pb-8 md:pt-8">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[38%] h-72 w-[80%] -translate-x-1/2 rounded-full bg-[#0055ff]/[0.07] blur-3xl"
      />

      <p className="relative text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Events marketplace</p>
      <h1 className="relative mx-auto mt-3 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-slate-950 md:text-6xl">
        Back the events your audience is in
      </h1>
      <p className="relative mx-auto mt-5 max-w-xl text-sm leading-relaxed text-slate-500 md:text-base">
        Browse live events, pick a sponsorship package and negotiate in one place. Cash and in-kind value are always shown separately.
      </p>

      <div className="relative mx-auto mt-10 flex max-w-4xl items-end justify-center -space-x-7 md:-space-x-8">
        {cards.map((card, index) => (
          <HeroCard key={card.key} card={card} index={index} />
        ))}

        {names[0] ? (
          <span
            className="absolute -top-2 left-[6%] rounded-2xl bg-[#0055ff] px-3 py-1.5 text-xs font-medium text-white shadow-lg md:left-[10%]"
            style={{ transform: "rotate(-6deg)" }}
          >
            {names[0]}
          </span>
        ) : null}
        {names[1] ? (
          <span
            className="absolute right-[6%] top-4 rounded-2xl bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white shadow-lg md:right-[10%]"
            style={{ transform: "rotate(5deg)" }}
          >
            {names[1]}
          </span>
        ) : null}
      </div>

      <div className="relative mt-10 flex flex-wrap items-center justify-center gap-3">
        <a
          href="#events-list"
          className="inline-flex h-11 items-center rounded-full bg-slate-950 px-6 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Browse events
        </a>
        <Link
          href={hostHref}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
          {hostLabel}
        </Link>
        {canOrganize ? (
          <Link
            href={manageHref}
            className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-slate-600 hover:text-slate-950"
          >
            My events & proposals
          </Link>
        ) : null}
      </div>
    </section>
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
      <EventsHero
        events={events}
        hostHref={hostHref}
        hostLabel={hostLabel}
        canOrganize={Boolean(viewer.canOrganize)}
        manageHref={`${dashboardBase}/manage`}
      />

      {SHOW_MARKETPLACE_STATS && stats.count > 0 ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <StatTile icon={Ticket} label="Live events" value={stats.count} />
          <StatTile icon={Wallet} label="Cash raised so far" value={formatGhs(stats.cash)} />
          <StatTile icon={Handshake} label="Partnerships agreed" value={stats.partners} />
        </div>
      ) : null}

      <div id="events-list" className="mt-8 flex scroll-mt-24 flex-col gap-3 md:flex-row md:items-center">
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
