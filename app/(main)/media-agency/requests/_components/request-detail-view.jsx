import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Coins,
  Download,
  MessageSquare,
  Play,
  Target,
  Tv2,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  canNegotiate,
  money,
  statusMeta,
} from "../_lib/request-helpers";
import {
  daysBetween,
  formatCompactCount,
  formatImpressions,
  isPlannerBrief,
  parseBookingNotes,
  plannerBriefSummary,
} from "../_lib/parse-booking-notes";
import { updateBookingStatus } from "../actions";
import { CampaignProgress } from "./campaign-progress";
import { FlightPeriodCalendar } from "./flight-period-calendar";

/** Blue theme tokens — matches the mock structure with a blue accent system. */
const BLUE = "#2563eb";
const BLUE_SOFT = "#e8f1ff";
const BLUE_SOFT_BORDER = "#d6e6ff";
const BLUE_DEEP = "#1d4ed8";

const card =
  "rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_24px_-18px_rgba(15,23,42,0.18)]";
const iconWell =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f1ff] text-[#2563eb]";

function MetricCard({ icon: Icon, label, value }) {
  return (
    <article className={cn(card, "flex min-w-0 items-center gap-3 px-3.5 py-3")}>
      <span className={iconWell}>
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold tracking-tight text-slate-950">
          {value}
        </p>
        <p className="text-[11px] text-slate-500">{label}</p>
      </div>
    </article>
  );
}

function DetailRow({ label, children }) {
  if (children == null || children === "" || children === "—") return null;
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-baseline gap-3 border-b border-slate-100 py-2 last:border-0 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <dt className="text-[13px] text-slate-500">{label}</dt>
      <dd className="truncate text-[13px] font-semibold text-slate-950">
        {children}
      </dd>
    </div>
  );
}

function ImpactGauge({ impressions }) {
  const label = formatCompactCount(impressions) || "—";
  const pct = impressions ? Math.min(90, 52 + Math.log10(impressions) * 8) : 12;
  const r = 44;
  const stroke = 9;
  const c = 2 * Math.PI * r;
  const offset = c - (c * pct) / 100;

  return (
    <div className="relative h-[120px] w-[120px] shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={BLUE_SOFT_BORDER}
          strokeWidth={stroke}
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={BLUE}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-[22px] flex flex-col items-center justify-center text-center">
        <p className="text-[17px] font-semibold leading-none tabular-nums tracking-tight text-slate-950">
          {label}
        </p>
        <p className="mt-1 max-w-[4.5rem] text-[9px] font-medium leading-tight text-slate-500">
          Est. impressions
        </p>
      </div>
    </div>
  );
}

function progressForStatus(status, createdAt) {
  const receivedAt = createdAt
    ? new Date(createdAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  if (status === "COMPLETED") {
    return [
      { label: "Request Received", time: receivedAt, state: "done" },
      { label: "Booking Confirmed", time: "", state: "done" },
      { label: "On Air", time: "", state: "done" },
      { label: "Completed", time: "", state: "done" },
    ];
  }
  if (status === "CONFIRMED") {
    return [
      { label: "Request Received", time: receivedAt, state: "done" },
      { label: "Booking Confirmed", time: "", state: "done" },
      { label: "On Air", time: "", state: "current" },
      { label: "Completed", time: "", state: "todo" },
    ];
  }
  if (status === "CANCELLED") {
    return [
      { label: "Request Received", time: receivedAt, state: "done" },
      { label: "Declined", time: "", state: "current" },
      { label: "On Air", time: "", state: "todo" },
      { label: "Completed", time: "", state: "todo" },
    ];
  }
  return [
    { label: "Request Received", time: receivedAt, state: "done" },
    { label: "Booking Confirmed", time: "", state: "current" },
    { label: "On Air", time: "", state: "todo" },
    { label: "Completed", time: "", state: "todo" },
  ];
}

export function RequestDetailView({
  booking,
  bookingType,
  siblingBookings,
  campaignLabel,
  requestTotal,
  assets,
  negotiateHref,
  bookingIdsValue,
  clientProfile = null,
}) {
  const status = statusMeta(booking.status);
  const parsed = parseBookingNotes(booking.notes);
  const planner =
    parsed.kind === "object" && isPlannerBrief(parsed.data)
      ? plannerBriefSummary(parsed.data)
      : null;

  const totalUnits = siblingBookings.reduce(
    (sum, item) => sum + (Number(item.quantity) > 0 ? Number(item.quantity) : 1),
    0
  );
  const lineItemsSum = siblingBookings.reduce(
    (sum, item) => sum + (Number(item.totalAmount) || 0),
    0
  );

  const sectionTitle =
    booking.row?.table?.section?.title || planner?.sectionTitle || null;
  const rateCardTitle = booking.rateCard?.title || planner?.rateCardTitle || null;
  const formatLabel =
    planner?.adFormatLabel ||
    booking.snapshotDescription?.split("·")[0]?.trim() ||
    sectionTitle ||
    "TVC";

  const impressionsRaw = planner?.impressions ?? null;
  const impressionsLabel = impressionsRaw
    ? formatImpressions(impressionsRaw)
    : null;
  const reachRaw =
    planner?.reach ??
    (impressionsRaw ? Math.round(impressionsRaw * 0.38) : null);
  const reachLabel = reachRaw ? formatImpressions(reachRaw) : null;

  const campaignTotal =
    planner?.campaignTotal != null
      ? planner.campaignTotal
      : requestTotal != null
        ? Number(requestTotal)
        : lineItemsSum > 0
          ? lineItemsSum
          : null;

  const start = booking.startDate;
  const end = booking.endDate;
  const durationDays = daysBetween(start, end) || planner?.dayCount || null;

  const primarySlotLabel =
    siblingBookings[0]?.snapshotDescription?.split("·")[0]?.trim() ||
    sectionTitle ||
    formatLabel;

  const titleText = campaignLabel || booking.clientName || "Media request";
  const clientDisplayName =
    booking.clientName || clientProfile?.name || null;
  const clientHref = clientProfile?.id
    ? `/brands/${clientProfile.id}?returnTo=${encodeURIComponent(
        `/media-agency/requests/${bookingType}/${booking.id}`
      )}&returnLabel=${encodeURIComponent("Back to request")}`
    : null;

  const flightLabel = (() => {
    if (!start && !end) return "TBD";
    const fmt = (d) =>
      new Date(d).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    const range = [start ? fmt(start) : "TBD", end ? fmt(end) : "TBD"].join(
      " – "
    );
    return durationDays != null ? `${range} (${durationDays} days)` : range;
  })();

  const airtimeLabel =
    bookingType === "MEDIA"
      ? [booking.listing?.name, booking.packageName, booking.duration]
          .filter(Boolean)
          .join(" · ") || "—"
      : `${totalUnits || 1} spot${(totalUnits || 1) === 1 ? "" : "s"} · ${primarySlotLabel}`;

  const steps = progressForStatus(booking.status, booking.createdAt);
  const isPending = booking.status === "PENDING";
  const deliverables =
    bookingType === "RATE_CARD" ? siblingBookings : [booking];

  const briefHref =
    assets?.[0]?.fileUrl ||
    (parsed.kind === "object"
      ? `data:application/json,${encodeURIComponent(JSON.stringify(parsed.data, null, 2))}`
      : parsed.kind === "text"
        ? `data:text/plain,${encodeURIComponent(parsed.text)}`
        : null);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3 pb-2">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-sm text-slate-500">
        <Link
          href="/media-agency/requests"
          className="inline-flex items-center gap-1 font-medium hover:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Requests
        </Link>
        <span className="text-slate-300">/</span>
        <span className="font-semibold text-slate-900">Request Details</span>
      </div>

      {/* Campaign header + actions (actions sit where Pending was) */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn(iconWell, "h-10 w-10 rounded-xl")}>
            <Tv2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-sans text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                {titleText}
              </h1>
              <span
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold",
                  status.className
                )}
              >
                <Clock3 className="h-3.5 w-3.5" />
                {status.label}
              </span>
            </div>
            {clientDisplayName ? (
              <p className="mt-0.5 truncate text-sm text-slate-500">
                Client:{" "}
                {clientHref ? (
                  <Link
                    href={clientHref}
                    className="font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    {clientDisplayName}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700">
                    {clientDisplayName}
                  </span>
                )}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {briefHref ? (
            <Button
              size="sm"
              variant="outline"
              className="h-9 rounded-full border-slate-300 px-3.5 text-xs"
              asChild
            >
              <a
                href={briefHref}
                download={assets?.[0] ? undefined : "campaign-brief.json"}
                target={assets?.[0] ? "_blank" : undefined}
                rel="noreferrer"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Download Brief
              </a>
            </Button>
          ) : null}

          {canNegotiate(booking) && negotiateHref ? (
            <Button
              size="sm"
              variant="outline"
              className="h-9 rounded-full border-slate-300 px-3.5 text-xs"
              asChild
            >
              <Link href={negotiateHref}>
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                Negotiate
              </Link>
            </Button>
          ) : null}

          {isPending ? (
            <>
              <form action={updateBookingStatus}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="bookingIds" value={bookingIdsValue} />
                <input type="hidden" name="bookingType" value={bookingType} />
                <input type="hidden" name="status" value="CONFIRMED" />
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 rounded-full px-4 text-xs hover:bg-[#1d4ed8]"
                  style={{ backgroundColor: BLUE }}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Confirm Booking
                </Button>
              </form>
              <form action={updateBookingStatus}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="bookingIds" value={bookingIdsValue} />
                <input type="hidden" name="bookingType" value={bookingType} />
                <input type="hidden" name="status" value="CANCELLED" />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-full border-slate-300 px-3.5 text-xs text-slate-700"
                >
                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                  Decline
                </Button>
              </form>
            </>
          ) : null}
        </div>
      </header>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        <MetricCard
          icon={Coins}
          label="Total Value"
          value={campaignTotal != null ? money(campaignTotal) : "—"}
        />
        <MetricCard
          icon={Users}
          label="Est. Impressions"
          value={impressionsLabel || "—"}
        />
        <MetricCard
          icon={Target}
          label="Est. Reach"
          value={reachLabel || "—"}
        />
        <MetricCard
          icon={Play}
          label="No. of Spots"
          value={String(totalUnits || booking.slots || 1)}
        />
      </div>

      {/* Main board */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* LEFT */}
        <div className="flex min-w-0 flex-col gap-3">
          <section className={cn(card, "p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">
              Booking Details
            </h2>
            <dl className="mt-1">
              <DetailRow label="Campaign">{titleText}</DetailRow>
              <DetailRow label="Rate Card">{rateCardTitle || "—"}</DetailRow>
              <DetailRow label="Section">{sectionTitle || formatLabel}</DetailRow>
              <DetailRow label="Flight Period">
                <FlightPeriodCalendar
                  startDate={start}
                  endDate={end}
                  label={flightLabel}
                />
              </DetailRow>
              <DetailRow label="Airtime">{airtimeLabel}</DetailRow>
            </dl>
          </section>

          <section className={cn(card, "px-4 py-3")}>
            <div className="grid gap-3 sm:grid-cols-2 sm:divide-x sm:divide-slate-100">
              <div className="min-w-0 sm:pr-3">
                <p className="text-xs text-slate-500">Audience</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-950">
                  {planner?.audience || "—"}
                </p>
              </div>
              <div className="min-w-0 sm:pl-3">
                <p className="text-xs text-slate-500">TV Format</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-950">
                  {planner?.adFormatLabel || formatLabel}
                </p>
              </div>
            </div>
          </section>

          <section className={cn(card, "p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">Cost Summary</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {planner?.subtotal != null ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Subtotal</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {money(planner.subtotal)}
                  </dd>
                </div>
              ) : null}
              {planner?.vat != null ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">VAT (15%)</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {money(planner.vat)}
                  </dd>
                </div>
              ) : null}
              {planner?.nhilGetfund != null ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">NHIL / GETFund (5%)</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {money(planner.nhilGetfund)}
                  </dd>
                </div>
              ) : null}
              {planner?.subtotal == null && campaignTotal != null ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Line total</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {money(lineItemsSum || campaignTotal)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <div
              className="mt-3 flex items-center justify-between rounded-xl px-3.5 py-2.5"
              style={{ backgroundColor: BLUE_SOFT }}
            >
              <span
                className="text-sm font-semibold"
                style={{ color: BLUE_DEEP }}
              >
                Total
              </span>
              <span
                className="text-base font-semibold tabular-nums"
                style={{ color: BLUE_DEEP }}
              >
                {campaignTotal != null ? money(campaignTotal) : "—"}
              </span>
            </div>
          </section>
        </div>

        {/* RIGHT */}
        <div className="flex min-w-0 flex-col gap-3">
          <CampaignProgress steps={steps} />

          <section
            className={cn(
              card,
              "flex items-center justify-between gap-3 border-[#d6e6ff] bg-gradient-to-br from-[#eef4ff] via-[#f5f8ff] to-white p-4"
            )}
          >
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-950">
                Estimated Campaign Impact
              </h2>
              <p className="mt-1 max-w-[14rem] text-xs leading-relaxed text-slate-500">
                Projected impressions for this flight based on booked inventory
                and audience.
              </p>
            </div>
            <ImpactGauge impressions={impressionsRaw} />
          </section>

          <section className={cn(card, "flex-1 p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">Deliverables</h2>
            <ul className="mt-3 space-y-2.5">
              {deliverables.slice(0, 3).map((item, index) => {
                const label =
                  item.snapshotDescription ||
                  item.packageName ||
                  item.listing?.name ||
                  primarySlotLabel ||
                  `Deliverable ${index + 1}`;
                const qty = item.quantity ?? item.slots ?? 1;
                const amount = item.totalAmount ?? campaignTotal;
                return (
                  <li
                    key={item.id || index}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: BLUE_SOFT,
                          color: BLUE,
                        }}
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <p className="truncate text-sm font-medium text-slate-800">
                        {qty} × {label}
                        {formatLabel ? (
                          <span className="text-slate-500">
                            {" "}
                            ({formatLabel})
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">
                      {amount != null ? money(amount) : "—"}
                    </p>
                  </li>
                );
              })}
              {deliverables.length > 3 ? (
                <li className="pl-7 text-xs text-slate-500">
                  +{deliverables.length - 3} more
                </li>
              ) : null}
            </ul>
          </section>

        </div>
      </div>
    </div>
  );
}
