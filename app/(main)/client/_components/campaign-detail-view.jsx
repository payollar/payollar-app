"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UploadButton } from "@uploadthing/react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock3,
  Coins,
  Download,
  FileText,
  MessageSquare,
  Pencil,
  Play,
  ShoppingCart,
  Target,
  Tv2,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addMediaPlannerCartItem } from "@/lib/media-planner-cart";
import {
  rebuildPlannerItemFromBooking,
  resumeUnpaidMediaBooking,
} from "@/lib/media-planner-edit-booking";
import {
  createClientMediaCampaignAsset,
  deleteClientMediaCampaignAsset,
} from "@/actions/media-campaign-assets";
import {
  MEDIA_ASSET_TYPES,
  mediaAssetTypeLabel,
} from "@/lib/media-campaign-assets";
import { money } from "@/app/(main)/media-agency/requests/_lib/request-helpers";
import {
  daysBetween,
  formatCompactCount,
  formatImpressions,
  isPlannerBrief,
  parseBookingNotes,
  plannerBriefSummary,
} from "@/app/(main)/media-agency/requests/_lib/parse-booking-notes";
import { CampaignProgress } from "@/app/(main)/media-agency/requests/_components/campaign-progress";
import { FlightPeriodCalendar } from "@/app/(main)/media-agency/requests/_components/flight-period-calendar";

const BLUE = "#2563eb";
const BLUE_SOFT = "#e8f1ff";
const BLUE_SOFT_BORDER = "#d6e6ff";
const BLUE_DEEP = "#1d4ed8";

const card =
  "rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_24px_-18px_rgba(15,23,42,0.18)]";
const iconWell =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f1ff] text-[#2563eb]";

function clientStatusMeta(booking) {
  if (booking.status === "CONFIRMED") {
    return {
      label: "Confirmed",
      className: "border-sky-200 bg-sky-50 text-sky-800",
    };
  }
  if (booking.status === "COMPLETED") {
    return {
      label: "Completed",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    };
  }
  if (booking.status === "CANCELLED") {
    return {
      label: "Cancelled",
      className: "border-rose-200 bg-rose-50 text-rose-700",
    };
  }
  return {
    label: "Awaiting payment",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  };
}

function progressForClientStatus(booking) {
  const receivedAt = booking.createdAt
    ? new Date(booking.createdAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  if (booking.status === "COMPLETED") {
    return [
      { label: "Submitted", time: receivedAt, state: "done" },
      { label: "Paid", time: "", state: "done" },
      { label: "On Air", time: "", state: "done" },
      { label: "Completed", time: "", state: "done" },
    ];
  }
  if (booking.status === "CONFIRMED") {
    return [
      { label: "Submitted", time: receivedAt, state: "done" },
      { label: "Paid", time: "", state: "done" },
      { label: "On Air", time: "", state: "current" },
      { label: "Completed", time: "", state: "todo" },
    ];
  }
  if (booking.status === "CANCELLED") {
    return [
      { label: "Submitted", time: receivedAt, state: "done" },
      { label: "Cancelled", time: "", state: "current" },
      { label: "On Air", time: "", state: "todo" },
      { label: "Completed", time: "", state: "todo" },
    ];
  }
  return [
    { label: "Submitted", time: receivedAt, state: "done" },
    { label: "Pay to confirm", time: "", state: "current" },
    { label: "On Air", time: "", state: "todo" },
    { label: "Completed", time: "", state: "todo" },
  ];
}

function MetricCard({ icon: Icon, label, value }) {
  return (
    <article className={cn(card, "flex min-w-0 items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-3.5 sm:py-3")}>
      <span className={cn(iconWell, "h-8 w-8 sm:h-9 sm:w-9")}>
        <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold tracking-tight text-slate-950 sm:text-[15px]">
          {value}
        </p>
        <p className="text-[10px] text-slate-500 sm:text-[11px]">{label}</p>
      </div>
    </article>
  );
}

function DetailRow({ label, children }) {
  if (children == null || children === "" || children === "—") return null;
  return (
    <div className="grid grid-cols-1 items-start gap-0.5 border-b border-slate-100 py-2.5 last:border-0 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-3 sm:py-2">
      <dt className="text-[12px] text-slate-500 sm:text-[13px]">{label}</dt>
      <dd className="min-w-0 break-words text-[13px] font-semibold text-slate-950 sm:truncate">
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

function parseUploadFiles(res) {
  if (!Array.isArray(res)) return [];
  return res
    .map((file) => {
      const serverData = file?.serverData || {};
      return {
        url: serverData.url || file?.url || file?.ufsUrl || "",
        key: serverData.key || file?.key || null,
        type: serverData.type || file?.type || "application/octet-stream",
        name: serverData.name || file?.name || "creative",
        size: serverData.size ?? file?.size ?? null,
      };
    })
    .filter((file) => file.url);
}

function guessAssetType(file) {
  const name = String(file?.name || "").toLowerCase();
  const type = String(file?.type || "").toLowerCase();
  if (name.includes("jingle") || type.startsWith("audio/")) return "jingle";
  if (name.includes("spot") || name.includes("produced")) return "produced-spot";
  if (name.includes("script") || name.includes("live-read")) return "live-read";
  if (type.startsWith("video/") || name.includes("tvc")) return "tvc";
  return "tvc";
}

export function ClientCampaignDetailView({
  booking,
  bookingType,
  siblingBookings = [],
  campaignLabel,
  requestTotal,
  assets: initialAssets = [],
  certificates = [],
  reports = [],
  negotiateHref,
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [assets, setAssets] = useState(initialAssets);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    setAssets(initialAssets);
  }, [initialAssets]);

  const status = clientStatusMeta(booking);
  const awaitingPayment =
    booking.awaitingPayment || booking.status === "PENDING";
  const parsed = parseBookingNotes(booking.notesMeta || booking.notes);
  const planner =
    parsed.kind === "object" && isPlannerBrief(parsed.data)
      ? plannerBriefSummary(parsed.data)
      : null;

  const totalUnits = siblingBookings.reduce(
    (sum, item) =>
      sum +
      (Number(item.quantity ?? item.slots) > 0
        ? Number(item.quantity ?? item.slots)
        : 1),
    0
  );
  const lineItemsSum = siblingBookings.reduce(
    (sum, item) => sum + (Number(item.totalAmount) || 0),
    0
  );

  const sectionTitle =
    booking.row?.table?.section?.title || planner?.sectionTitle || null;
  const rateCardTitle =
    booking.rateCard?.title ||
    booking.listing?.name ||
    planner?.rateCardTitle ||
    null;
  const formatLabel =
    planner?.adFormatLabel ||
    booking.snapshotDescription?.split("·")[0]?.trim() ||
    sectionTitle ||
    booking.listing?.listingType ||
    "Media";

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
          : booking.totalAmount != null
            ? Number(booking.totalAmount)
            : null;

  const start = booking.startDate;
  const end = booking.endDate;
  const durationDays = daysBetween(start, end) || planner?.dayCount || null;
  const primarySlotLabel =
    siblingBookings[0]?.snapshotDescription?.split("·")[0]?.trim() ||
    sectionTitle ||
    formatLabel;

  const titleText =
    campaignLabel ||
    booking.mediaCampaignName ||
    booking.packageName ||
    "Media campaign";

  const agencyName = booking.agency?.agencyName || null;
  const agencyHref = booking.agency?.id
    ? `/media-agencies/${booking.agency.id}`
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

  const steps = progressForClientStatus(booking);
  const deliverables =
    bookingType === "RATE_CARD" ? siblingBookings : [booking];

  const canNegotiate =
    awaitingPayment &&
    !booking.mediaInvoiceId &&
    booking.totalAmount != null &&
    Number(booking.totalAmount) > 0 &&
    negotiateHref;

  const canPay =
    awaitingPayment &&
    bookingType === "RATE_CARD" &&
    campaignTotal != null &&
    Number(campaignTotal) > 0;

  const nextSteps = useMemo(() => {
    const stepsList = [];
    if (awaitingPayment) {
      stepsList.push({
        id: "pay",
        done: false,
        title: "Complete payment",
        body: "Confirm this campaign by checking out. Spots stay reserved once paid.",
      });
      if (booking.canEditCampaign) {
        stepsList.push({
          id: "edit",
          done: false,
          title: "Review schedule",
          body: "Adjust dates, slots, or format before you pay.",
        });
      }
      if (canNegotiate) {
        stepsList.push({
          id: "negotiate",
          done: false,
          title: "Negotiate rate",
          body: "Message the agency if you want a different price.",
        });
      }
    } else if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") {
      stepsList.push({
        id: "creative",
        done: assets.length > 0,
        title: assets.length > 0 ? "Creatives submitted" : "Upload creatives",
        body:
          assets.length > 0
            ? "You can add more files anytime before air date."
            : "Send your TVC, jingle, or script so the station can air on time.",
      });
      if (booking.mediaInvoiceId) {
        stepsList.push({
          id: "invoice",
          done: true,
          title: "Invoice available",
          body: "Download or email your receipt from invoices.",
        });
      }
      stepsList.push({
        id: "proof",
        done: certificates.length > 0,
        title:
          certificates.length > 0
            ? "Proof of airing ready"
            : "Proof of airing",
        body:
          certificates.length > 0
            ? "Transmission certificates are ready to download."
            : "Certificates appear here after the campaign airs.",
      });
    } else if (booking.status === "CANCELLED") {
      stepsList.push({
        id: "cancelled",
        done: true,
        title: "Campaign cancelled",
        body: "This booking is no longer active. Start a new campaign anytime.",
      });
    }
    return stepsList;
  }, [
    awaitingPayment,
    booking.canEditCampaign,
    booking.status,
    booking.mediaInvoiceId,
    canNegotiate,
    assets.length,
    certificates.length,
  ]);

  const handleEdit = () => {
    setEditing(true);
    try {
      const result = resumeUnpaidMediaBooking(booking);
      if (!result?.success || !result?.href) {
        toast.error(result?.error || "Could not open campaign for editing");
        return;
      }
      toast.message("Opening the scheduler — edit, then check out when ready.");
      router.push(result.href);
    } catch (error) {
      console.error(error);
      toast.error("Could not open campaign for editing");
    } finally {
      setEditing(false);
    }
  };

  const handlePay = () => {
    setPaying(true);
    try {
      const item = rebuildPlannerItemFromBooking(booking);
      if (!item?.rateCardId) {
        toast.error("This campaign can’t be checked out from here");
        return;
      }
      addMediaPlannerCartItem(item);
      toast.success("Added to cart — complete payment to confirm");
      router.push("/products/media-cart");
    } catch (error) {
      console.error(error);
      toast.error("Could not start checkout");
    } finally {
      setPaying(false);
    }
  };

  const handleUploadComplete = async (res) => {
    const uploaded = parseUploadFiles(res);
    if (!uploaded.length) {
      toast.error("Upload finished but file URL was missing");
      return;
    }
    setUploading(true);
    try {
      const created = [];
      for (const file of uploaded) {
        const result = await createClientMediaCampaignAsset({
          bookingType,
          bookingId: booking.id,
          assetType: guessAssetType(file),
          fileUrl: file.url,
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          fileKey: file.key,
          title: file.name.replace(/\.[^.]+$/, ""),
        });
        if (!result?.success) {
          toast.error(result?.error || "Could not save creative");
          continue;
        }
        created.push(result.asset);
      }
      if (created.length) {
        setAssets((current) => [...created, ...current]);
        toast.success(
          created.length === 1
            ? "Creative submitted to the agency"
            : `${created.length} creatives submitted`
        );
        router.refresh();
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAsset = async (assetId) => {
    setDeletingId(assetId);
    try {
      const result = await deleteClientMediaCampaignAsset(assetId);
      if (!result?.success) {
        toast.error(result?.error || "Could not remove creative");
        return;
      }
      setAssets((current) => current.filter((asset) => asset.id !== assetId));
      toast.success("Creative removed");
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  const showMobileBar =
    canPay ||
    booking.canEditCampaign ||
    canNegotiate ||
    booking.status === "CONFIRMED";

  const stepAction = (step) => {
    if (step.id === "pay" && canPay) {
      return (
        <Button
          type="button"
          size="sm"
          className="h-9 w-full rounded-full text-xs hover:bg-[#1d4ed8] sm:h-8 sm:w-auto sm:px-3"
          style={{ backgroundColor: BLUE }}
          disabled={paying}
          onClick={handlePay}
        >
          Pay
        </Button>
      );
    }
    if (step.id === "edit" && booking.canEditCampaign) {
      return (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 w-full rounded-full text-xs sm:h-8 sm:w-auto sm:px-3"
          disabled={editing}
          onClick={handleEdit}
        >
          Edit
        </Button>
      );
    }
    if (step.id === "negotiate" && canNegotiate) {
      return (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-9 w-full rounded-full text-xs sm:h-8 sm:w-auto sm:px-3"
        >
          <Link href={negotiateHref}>Chat</Link>
        </Button>
      );
    }
    if (step.id === "creative" && !step.done) {
      return (
        <a
          href="#creatives"
          className="inline-flex h-9 w-full items-center justify-center rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-8 sm:w-auto"
        >
          Upload
        </a>
      );
    }
    if (step.id === "invoice" && booking.mediaInvoiceId) {
      return (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-9 w-full rounded-full text-xs sm:h-8 sm:w-auto sm:px-3"
        >
          <Link
            href={`/client/media?tab=invoices&invoice=${booking.mediaInvoiceId}`}
          >
            View
          </Link>
        </Button>
      );
    }
    if (step.id === "proof" && certificates.length > 0) {
      return (
        <a
          href="#proof"
          className="inline-flex h-9 w-full items-center justify-center rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-8 sm:w-auto"
        >
          Open
        </a>
      );
    }
    return null;
  };

  return (
    <div
      className={cn(
        "mx-auto flex max-w-6xl flex-col gap-3",
        showMobileBar ? "pb-24 sm:pb-2" : "pb-2"
      )}
    >
      <div className="flex items-center gap-1.5 text-sm text-slate-500">
        <Link
          href="/client/media"
          className="inline-flex items-center gap-1 font-medium hover:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="sm:hidden">Back</span>
          <span className="hidden sm:inline">Campaigns</span>
        </Link>
        <span className="hidden text-slate-300 sm:inline">/</span>
        <span className="hidden font-semibold text-slate-900 sm:inline">
          Campaign details
        </span>
      </div>

      <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn(iconWell, "hidden h-10 w-10 rounded-xl sm:flex")}>
            <Tv2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="max-w-full font-sans text-[1.35rem] font-semibold leading-tight tracking-tight text-slate-950 sm:text-2xl">
                {titleText}
              </h1>
              <span
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold",
                  status.className
                )}
              >
                <Clock3 className="h-3.5 w-3.5" />
                {status.label}
              </span>
              {booking.listing?.listingType ? (
                <span className="inline-flex h-7 items-center rounded-full bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-600">
                  {booking.listing.listingType}
                </span>
              ) : null}
            </div>
            {agencyName ? (
              <p className="mt-1 truncate text-sm text-slate-500">
                With{" "}
                {agencyHref ? (
                  <Link
                    href={agencyHref}
                    className="font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    {agencyName}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700">{agencyName}</span>
                )}
              </p>
            ) : null}
          </div>
        </div>

        {/* Desktop actions — mobile uses sticky bar */}
        <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
          {canPay ? (
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-full px-4 text-xs hover:bg-[#1d4ed8]"
              style={{ backgroundColor: BLUE }}
              disabled={paying}
              onClick={handlePay}
            >
              <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
              {paying ? "Opening…" : `Pay now · ${money(campaignTotal)}`}
            </Button>
          ) : null}
          {booking.canEditCampaign ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 rounded-full border-slate-300 px-3.5 text-xs"
              disabled={editing}
              onClick={handleEdit}
            >
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              {editing ? "Opening…" : "Edit schedule"}
            </Button>
          ) : null}
          {canNegotiate ? (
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
          {booking.mediaInvoiceId ? (
            <Button
              size="sm"
              variant="outline"
              className="h-9 rounded-full border-slate-300 px-3.5 text-xs"
              asChild
            >
              <Link
                href={`/client/media?tab=invoices&invoice=${booking.mediaInvoiceId}`}
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Invoice
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      <section
        className={cn(
          card,
          "border-[#d6e6ff] bg-gradient-to-br from-[#eef4ff] via-white to-white p-3.5 sm:p-4"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-950">Your next steps</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              What you can do on this campaign right now.
            </p>
          </div>
          {campaignTotal != null ? (
            <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">
              {money(campaignTotal)}
            </p>
          ) : null}
        </div>
        <ul className="mt-3 space-y-2.5">
          {nextSteps.map((step) => {
            const action = stepAction(step);
            return (
              <li
                key={step.id}
                className="flex flex-col gap-2.5 rounded-xl bg-white/80 px-3 py-3 ring-1 ring-slate-100 sm:flex-row sm:items-start sm:gap-3 sm:py-2.5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                      step.done
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-[#e8f1ff] text-[#2563eb]"
                    )}
                  >
                    {step.done ? (
                      <Check className="h-3 w-3" strokeWidth={3} />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {step.body}
                    </p>
                  </div>
                </div>
                {action ? (
                  <div className="w-full pl-8 sm:w-auto sm:pl-0">{action}</div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:gap-2.5 xl:grid-cols-4">
        <MetricCard
          icon={Coins}
          label="Total value"
          value={campaignTotal != null ? money(campaignTotal) : "—"}
        />
        <MetricCard
          icon={Users}
          label="Est. impressions"
          value={impressionsLabel || "—"}
        />
        <MetricCard
          icon={Target}
          label="Est. reach"
          value={reachLabel || "—"}
        />
        <MetricCard
          icon={Play}
          label="Spots"
          value={String(totalUnits || booking.slots || 1)}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <section className={cn(card, "p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">
              Campaign details
            </h2>
            <dl className="mt-1">
              <DetailRow label="Campaign">{titleText}</DetailRow>
              <DetailRow label="Rate card">{rateCardTitle || "—"}</DetailRow>
              <DetailRow label="Section">{sectionTitle || formatLabel}</DetailRow>
              <DetailRow label="Location">
                {booking.listing?.location || "—"}
              </DetailRow>
              <DetailRow label="Flight period">
                <FlightPeriodCalendar
                  startDate={start}
                  endDate={end}
                  label={flightLabel}
                />
              </DetailRow>
              <DetailRow label="Airtime">{airtimeLabel}</DetailRow>
            </dl>
          </section>

          <section className={cn(card, "px-3.5 py-3 sm:px-4")}>
            <div className="grid grid-cols-2 gap-3 sm:divide-x sm:divide-slate-100">
              <div className="min-w-0 sm:pr-3">
                <p className="text-xs text-slate-500">Audience</p>
                <p className="mt-0.5 text-sm font-semibold leading-snug text-slate-950">
                  {planner?.audience || "—"}
                </p>
              </div>
              <div className="min-w-0 sm:pl-3">
                <p className="text-xs text-slate-500">Format</p>
                <p className="mt-0.5 text-sm font-semibold leading-snug text-slate-950">
                  {planner?.adFormatLabel || formatLabel}
                </p>
              </div>
            </div>
          </section>

          <section className={cn(card, "p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">Cost summary</h2>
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
            {canPay ? (
              <Button
                type="button"
                className="mt-3 h-10 w-full rounded-full text-sm hover:bg-[#1d4ed8]"
                style={{ backgroundColor: BLUE }}
                disabled={paying}
                onClick={handlePay}
              >
                <ShoppingCart className="mr-1.5 h-4 w-4" />
                {paying ? "Opening checkout…" : "Go to checkout"}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            ) : null}
          </section>

          <section id="creatives" className={cn(card, "scroll-mt-24 p-3.5 sm:scroll-mt-6 sm:p-4")}>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-950">
                  Creatives
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Upload spots for this campaign. The agency receives them
                  automatically.
                </p>
              </div>
              {booking.status !== "CANCELLED" ? (
                <UploadButton
                  endpoint="mediaCampaignAsset"
                  appearance={{
                    container: "w-auto",
                    button:
                      "h-8 rounded-full bg-[#2563eb] px-3 text-xs font-semibold text-white ut-ready:bg-[#2563eb] ut-uploading:bg-[#1d4ed8]",
                    allowedContent: "hidden",
                  }}
                  content={{
                    button({ ready, isUploading }) {
                      if (isUploading || uploading) return "Uploading…";
                      if (!ready) return "Preparing…";
                      return (
                        <span className="inline-flex items-center gap-1.5">
                          <Upload className="h-3.5 w-3.5" />
                          Upload
                        </span>
                      );
                    },
                  }}
                  onClientUploadComplete={handleUploadComplete}
                  onUploadError={(error) => {
                    toast.error(error?.message || "Upload failed");
                  }}
                />
              ) : null}
            </div>

            {assets.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                <Upload className="mx-auto h-5 w-5 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  No creatives yet
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  TVC, jingle, produced spot, or live-read script
                </p>
                <p className="mt-2 text-[10px] text-slate-400">
                  Supported: {MEDIA_ASSET_TYPES.map((t) => t.label).join(", ")}
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
                {assets.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {asset.title || asset.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {mediaAssetTypeLabel(asset.assetType)}
                        {asset.status ? ` · ${asset.status}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {asset.fileUrl ? (
                        <a
                          href={asset.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
                          aria-label="Download"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={deletingId === asset.id}
                        onClick={() => handleDeleteAsset(asset.id)}
                        className="h-8 rounded-full px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      >
                        {deletingId === asset.id ? "…" : "Remove"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <CampaignProgress steps={steps} />

          <section
            className={cn(
              card,
              "flex flex-col items-center gap-4 border-[#d6e6ff] bg-gradient-to-br from-[#eef4ff] via-[#f5f8ff] to-white p-3.5 sm:flex-row sm:justify-between sm:gap-3 sm:p-4"
            )}
          >
            <div className="min-w-0 w-full text-center sm:text-left">
              <h2 className="text-sm font-semibold text-slate-950">
                Estimated impact
              </h2>
              <p className="mx-auto mt-1 max-w-[16rem] text-xs leading-relaxed text-slate-500 sm:mx-0 sm:max-w-[14rem]">
                Projected impressions for this flight based on booked inventory
                and audience.
              </p>
            </div>
            <ImpactGauge impressions={impressionsRaw} />
          </section>

          <section className={cn(card, "p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">Deliverables</h2>
            <ul className="mt-3 space-y-2.5">
              {deliverables.slice(0, 6).map((item, index) => {
                const label =
                  item.snapshotDescription ||
                  item.packageName ||
                  item.listing?.name ||
                  item.rateCard?.title ||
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
                      </p>
                    </div>
                    {amount != null ? (
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">
                        {money(amount)}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="proof" className={cn(card, "scroll-mt-6 p-4")}>
            <h2 className="text-sm font-semibold text-slate-950">
              Proof & reports
            </h2>
            {certificates.length === 0 && reports.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Transmission certificates and performance reports will show up
                here after the agency shares them.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {certificates.map((cert) => (
                  <li
                    key={cert.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {cert.stationName ||
                            cert.fileName ||
                            "Transmission certificate"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Proof of airing
                          {cert.airDate
                            ? ` · ${new Date(cert.airDate).toLocaleDateString()}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {cert.fileUrl ? (
                      <a
                        href={cert.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Open
                      </a>
                    ) : null}
                  </li>
                ))}
                {reports.map((report) => (
                  <li
                    key={report.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BarChart3 className="h-4 w-4 shrink-0 text-[#2563eb]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {report.title || "Campaign report"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {report.reportType || "Performance report"}
                        </p>
                      </div>
                    </div>
                    {report.fileUrl ? (
                      <a
                        href={report.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Open
                      </a>
                    ) : (
                      <Link
                        href="/client/media?tab=reports"
                        className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        View
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {showMobileBar ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur sm:hidden">
          <div className="mx-auto flex max-w-6xl gap-2">
            {canPay ? (
              <Button
                type="button"
                className="h-11 flex-1 rounded-full text-sm hover:bg-[#1d4ed8]"
                style={{ backgroundColor: BLUE }}
                disabled={paying}
                onClick={handlePay}
              >
                <ShoppingCart className="mr-1.5 h-4 w-4" />
                {paying ? "Opening…" : `Pay · ${money(campaignTotal)}`}
              </Button>
            ) : booking.status === "CONFIRMED" ? (
              <Button asChild className="h-11 flex-1 rounded-full text-sm hover:bg-[#1d4ed8]" style={{ backgroundColor: BLUE }}>
                <a href="#creatives">
                  <Upload className="mr-1.5 h-4 w-4" />
                  Upload creative
                </a>
              </Button>
            ) : null}
            {booking.canEditCampaign ? (
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-11 rounded-full border-slate-300 px-3.5",
                  canPay ? "shrink-0" : "flex-1"
                )}
                disabled={editing}
                onClick={handleEdit}
              >
                <Pencil className="h-4 w-4" />
                <span className={canPay ? "sr-only" : "ml-1.5"}>Edit</span>
              </Button>
            ) : null}
            {canNegotiate ? (
              <Button
                asChild
                variant="outline"
                className={cn(
                  "h-11 rounded-full border-slate-300 px-3.5",
                  canPay || booking.canEditCampaign ? "shrink-0" : "flex-1"
                )}
              >
                <Link href={negotiateHref} aria-label="Negotiate">
                  <MessageSquare className="h-4 w-4" />
                  <span
                    className={
                      canPay || booking.canEditCampaign ? "sr-only" : "ml-1.5"
                    }
                  >
                    Negotiate
                  </span>
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
