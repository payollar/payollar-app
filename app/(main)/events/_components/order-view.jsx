"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { UploadButton } from "@uploadthing/react";
import { ArrowLeft, ArrowRight, Check, CircleDashed, Loader2, Minus, X } from "lucide-react";
import { recordEventPayment, reviewEventReport, submitEventReport, updateEventDeliverable } from "@/actions/events";
import {
  DELIVERABLE_STATUS_META,
  PARTNERSHIP_STATUS_META,
  REPORT_STATUS_META,
  canSubmitEventReport,
  formatGhs,
} from "@/lib/events";
import { buildMediaCheckoutFees } from "@/lib/media-fees";
import { cn } from "@/lib/utils";

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";
const textareaClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";
const cardClass = "rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]";
const primaryButton =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60";
const secondaryButton =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60";

function Pill({ meta }) {
  if (!meta) return null;
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>
      {meta.label}
    </span>
  );
}

function StepIcon({ state }) {
  if (state === "done") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">
        <Check className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (state === "current") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-slate-950 bg-white">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-950" />
      </span>
    );
  }
  if (state === "skipped") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Minus className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-300">
      <CircleDashed className="h-3.5 w-3.5" />
    </span>
  );
}

function SectionTitle({ children, hint }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-sm font-semibold text-slate-950">{children}</h2>
      {hint ? <p className="text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function EventOrderView({ order, basePath }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(null);

  const { side, counterpart, progress, nextAction, event, deliverables, report } = order;
  const isOrganizer = side === "ORGANIZER";
  const hasCash = Number(order.cashAmount) > 0;

  const run = (key, task, success) => {
    setBusy(key);
    startTransition(async () => {
      try {
        await task();
        toast.success(success);
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Something went wrong");
      } finally {
        setBusy(null);
      }
    });
  };

  // Orders paid directly before escrow existed still use the old sent/confirmed steps.
  const legacyDirect = hasCash && Boolean(order.cashSentAt) && !order.paidAt;
  const paymentState = !hasCash
    ? null
    : order.releasedAt
      ? "released"
      : order.paidAt
        ? "held"
        : order.cashReceivedAt
          ? "received"
          : order.cashSentAt
            ? "sent"
            : "due";
  const fees = hasCash ? buildMediaCheckoutFees(order.cashAmount) : null;

  useEffect(() => {
    const notice = searchParams.get("payment");
    if (notice === "success") toast.success("Payment received. Payollar holds it until the order is complete.");
    if (notice === "mismatch") toast.error("The amount paid did not match this order. Contact Payollar support.");
    if (notice === "failed") toast.error("The payment did not go through. Please try again.");
  }, [searchParams]);

  const payThroughPayollar = () =>
    run(
      "pay",
      async () => {
        const res = await fetch("/api/paystack/initialize-event-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ partnershipId: order.id }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.authorizationUrl) throw new Error(data.error || "Could not start the payment");
        window.location.href = data.authorizationUrl;
      },
      "Opening secure payment"
    );

  const ownDeliverables = deliverables.filter((item) => item.party === side);
  const theirDeliverables = deliverables.filter((item) => item.party !== side);
  const reportOpen = canSubmitEventReport(event.startsAt);

  return (
    <div className="mx-auto max-w-6xl pb-16">
      <Link href={`${basePath}/manage`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to events
      </Link>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Order</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{event.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isOrganizer ? "Sponsor" : "Organizer"}: <span className="font-medium text-slate-700">{counterpart?.name}</span> · {format(new Date(event.startsAt), "MMM d, yyyy")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Pill meta={PARTNERSHIP_STATUS_META[order.status]} />
          <Link href={`/messages/event/${order.proposalId}`} className={secondaryButton}>
            Negotiation
          </Link>
        </div>
      </div>

      {/* Progress */}
      <section className={cn(cardClass, "mt-6")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-950">{progress.percent}% complete</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {nextAction ? <>Next: <span className="font-semibold text-slate-800">{nextAction}</span></> : "Nothing is waiting on you right now."}
            </p>
          </div>
          <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>

        <ol className="mt-5 grid gap-4 md:grid-cols-5">
          {progress.steps.map((step) => (
            <li key={step.id} className="flex gap-3 md:flex-col md:gap-2">
              <StepIcon state={step.state} />
              <div className="min-w-0">
                <p className={cn("text-sm font-semibold", step.state === "skipped" ? "text-slate-400" : "text-slate-950")}>{step.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-6">
          {/* Payment */}
          <section className={cardClass}>
            <SectionTitle hint={legacyDirect ? "Paid directly between the parties" : "Held by Payollar until the order is complete"}>Payment</SectionTitle>
            {!hasCash ? (
              <p className="mt-3 text-sm text-slate-500">No cash is due on this order. Only in-kind items are involved.</p>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Cash due</p>
                    <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-950">{formatGhs(order.cashAmount)}</p>
                  </div>
                    <Pill
                    meta={
                      paymentState === "released"
                        ? { label: "Paid out to organizer", className: "border-emerald-200 bg-emerald-50 text-emerald-700" }
                        : paymentState === "held"
                          ? { label: "Held by Payollar", className: "border-sky-200 bg-sky-50 text-sky-700" }
                          : paymentState === "received"
                            ? { label: "Received", className: "border-emerald-200 bg-emerald-50 text-emerald-700" }
                            : paymentState === "sent"
                              ? { label: "Sent, awaiting confirmation", className: "border-sky-200 bg-sky-50 text-sky-700" }
                              : { label: "Awaiting payment", className: "border-amber-200 bg-amber-50 text-amber-700" }
                    }
                  />
                </div>

                {order.cashSentAt ? (
                  <p className="text-xs text-slate-600">
                    Sent {format(new Date(order.cashSentAt), "MMM d, p")}
                    {order.cashReference ? <> · Reference: <span className="font-mono">{order.cashReference}</span></> : null}
                    {order.cashNote ? <> · {order.cashNote}</> : null}
                  </p>
                ) : null}
                {order.cashReceivedAt ? (
                  <p className="text-xs text-slate-600">Confirmed received {format(new Date(order.cashReceivedAt), "MMM d, p")}</p>
                ) : null}

                {order.paidAt && !order.releasedAt ? (
                  <div className="rounded-2xl bg-sky-50 p-4 text-sm text-sky-950">
                    <p className="font-semibold">Held by Payollar</p>
                    <p className="mt-1 text-xs text-sky-900">
                      Received {format(new Date(order.paidAt), "MMM d, p")}. Payollar pays {isOrganizer ? "you" : "the organizer"} once every deliverable is confirmed and the report is approved.
                    </p>
                  </div>
                ) : null}

                {order.releasedAt ? (
                  <p className="text-xs text-slate-600">
                    Paid out {format(new Date(order.releasedAt), "MMM d, p")}
                    {order.releaseReference ? <> · Reference: <span className="font-mono">{order.releaseReference}</span></> : null}
                  </p>
                ) : null}

                {!isOrganizer && !order.paidAt && !legacyDirect && order.status === "AGREED" && fees ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs text-slate-500">
                      <p>Cash {formatGhs(fees.agreedTotal)} + platform fee {formatGhs(fees.platformFee)} + card processing {formatGhs(fees.processingFee)}</p>
                      <p className="mt-1">Payollar holds the cash and pays {counterpart?.name} once the order is complete.</p>
                    </div>
                    <button type="button" disabled={isPending} onClick={payThroughPayollar} className={cn(primaryButton, "self-start")}>
                      {busy === "pay" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Pay {formatGhs(fees.charge)} through Payollar
                    </button>
                  </div>
                ) : null}

                {isOrganizer && !order.paidAt && !legacyDirect && order.status === "AGREED" ? (
                  <p className="text-xs text-slate-500">Waiting for {counterpart?.name} to pay through Payollar.</p>
                ) : null}

                {isOrganizer && order.cashSentAt && !order.cashReceivedAt && order.status === "AGREED" ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-slate-600">Confirm only once the money has arrived in your account.</p>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => run("received", () => recordEventPayment(order.id, "RECEIVED"), "Payment confirmed")}
                      className={primaryButton}
                    >
                      {busy === "received" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Confirm payment received
                    </button>
                  </div>
                ) : null}

              </div>
            )}
          </section>

          {/* Deliverables */}
          <section className={cardClass}>
            <SectionTitle hint="Each side marks its items delivered; the other side confirms">Deliverables</SectionTitle>

            {deliverables.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Nothing is listed to deliver on this order.</p>
            ) : (
              <div className="mt-4 grid gap-5 md:grid-cols-2">
                <DeliverableList
                  title={isOrganizer ? "Yours to deliver" : "From the organizer"}
                  items={isOrganizer ? ownDeliverables : theirDeliverables}
                  side={side}
                  isPending={isPending}
                  busy={busy}
                  onDeliver={(item, formData) =>
                    run(`deliver-${item.id}`, () => updateEventDeliverable(item.id, "DELIVER", formData), "Marked as delivered")
                  }
                  onConfirm={(item) => run(`confirm-${item.id}`, () => updateEventDeliverable(item.id, "CONFIRM"), "Delivery confirmed")}
                />
                <DeliverableList
                  title={isOrganizer ? "From the sponsor" : "Yours to deliver"}
                  items={isOrganizer ? theirDeliverables : ownDeliverables}
                  side={side}
                  isPending={isPending}
                  busy={busy}
                  onDeliver={(item, formData) =>
                    run(`deliver-${item.id}`, () => updateEventDeliverable(item.id, "DELIVER", formData), "Marked as delivered")
                  }
                  onConfirm={(item) => run(`confirm-${item.id}`, () => updateEventDeliverable(item.id, "CONFIRM"), "Delivery confirmed")}
                />
              </div>
            )}
          </section>

          {/* Event report */}
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle hint={report ? undefined : "Sent by the organizer after the event"}>Event report</SectionTitle>
              {report ? <Pill meta={REPORT_STATUS_META[report.status]} /> : null}
            </div>

            {report ? <ReportSummary report={report} /> : null}

            {isOrganizer && order.status === "AGREED" && (!report || report.status === "REVISION_REQUESTED") ? (
              reportOpen ? (
                <ReportForm
                  busy={busy === "report"}
                  disabled={isPending}
                  revision={report?.status === "REVISION_REQUESTED" ? report.feedback : null}
                  onSubmit={(formData) => run("report", () => submitEventReport(order.id, formData), "Report sent to the sponsor")}
                />
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  The report opens once the event starts on {format(new Date(event.startsAt), "MMM d, yyyy")}.
                </p>
              )
            ) : null}

            {!isOrganizer && report?.status === "SUBMITTED" && order.status === "AGREED" ? (
              <ReportReview
                busy={busy}
                disabled={isPending}
                onApprove={() => run("approve", () => reviewEventReport(order.id, "APPROVE"), "Report approved")}
                onRequestChanges={(feedback) =>
                  run("changes", () => reviewEventReport(order.id, "REQUEST_CHANGES", feedback), "Changes requested")
                }
              />
            ) : null}

            {!isOrganizer && !report ? (
              <p className="mt-3 text-sm text-slate-500">The organizer will send a report after the event.</p>
            ) : null}
          </section>
        </div>

        <aside className="space-y-5">
          <section className={cardClass}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Agreed value</p>
            <div className="mt-3 space-y-3">
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[11px] text-slate-400">Cash</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">{formatGhs(order.cashAmount)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[11px] text-slate-400">In-kind (estimated)</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-700">{formatGhs(order.inKindValue)}</p>
                {order.inKindDescription ? <p className="mt-1 whitespace-pre-line text-xs text-slate-500">{order.inKindDescription}</p> : null}
              </div>
            </div>
            <p className="mt-3 text-[11px] text-slate-400">Cash and in-kind are never added together.</p>
          </section>

          <section className={cardClass}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Links</p>
            <div className="mt-3 space-y-2">
              <Link href={`/messages/event/${order.proposalId}`} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                Negotiation thread
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link href={`${basePath}/${event.slug}`} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                Event page
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function DeliverableList({ title, items, side, isPending, busy, onDeliver, onConfirm }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      {items.length === 0 ? <p className="mt-2 text-sm text-slate-500">Nothing here.</p> : null}
      <ul className="mt-2 space-y-2.5">
        {items.map((item) => (
          <DeliverableRow
            key={item.id}
            item={item}
            mine={item.party === side}
            disabled={isPending}
            busy={busy === `deliver-${item.id}` || busy === `confirm-${item.id}`}
            onDeliver={onDeliver}
            onConfirm={onConfirm}
          />
        ))}
      </ul>
    </div>
  );
}

function DeliverableRow({ item, mine, disabled, busy, onDeliver, onConfirm }) {
  const [open, setOpen] = useState(false);
  const [proofUrl, setProofUrl] = useState("");
  const [proofNote, setProofNote] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const formData = new FormData();
    formData.append("proofUrl", proofUrl);
    formData.append("proofNote", proofNote);
    onDeliver(item, formData);
    setOpen(false);
  };

  return (
    <li className="rounded-2xl border border-slate-200 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-900">{item.title}</p>
        <Pill meta={DELIVERABLE_STATUS_META[item.status]} />
      </div>
      {item.proofUrl || item.proofNote ? (
        <p className="mt-1.5 text-xs text-slate-500">
          {item.proofUrl ? (
            <a href={item.proofUrl} target="_blank" rel="noreferrer" className="font-semibold text-slate-700 underline-offset-2 hover:underline">
              View proof
            </a>
          ) : null}
          {item.proofUrl && item.proofNote ? " · " : null}
          {item.proofNote}
        </p>
      ) : null}

      {mine && item.status === "PENDING" ? (
        open ? (
          <form onSubmit={submit} className="mt-3 space-y-2">
            <input className={inputClass} placeholder="Proof link (optional)" value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} maxLength={500} />
            <input className={inputClass} placeholder="What you did (optional)" value={proofNote} onChange={(e) => setProofNote(e.target.value)} maxLength={1000} />
            <div className="flex gap-2">
              <button type="submit" disabled={disabled || busy} className={primaryButton}>
                Mark delivered
              </button>
              <button type="button" onClick={() => setOpen(false)} className={secondaryButton}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button type="button" disabled={disabled || busy} onClick={() => setOpen(true)} className={cn(secondaryButton, "mt-3")}>
            Mark as delivered
          </button>
        )
      ) : null}

      {!mine && item.status === "DELIVERED" ? (
        <button type="button" disabled={disabled || busy} onClick={() => onConfirm(item)} className={cn(primaryButton, "mt-3")}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Confirm delivery
        </button>
      ) : null}
    </li>
  );
}

function ReportSummary({ report }) {
  return (
    <div className="mt-4 space-y-3 text-sm text-slate-700">
      <p className="whitespace-pre-line leading-relaxed">{report.summary}</p>
      <div className="flex flex-wrap gap-2 text-xs">
        {report.attendance != null ? <span className="rounded-full bg-slate-100 px-3 py-1">Attendance: {report.attendance.toLocaleString()}</span> : null}
        {report.reach != null ? <span className="rounded-full bg-slate-100 px-3 py-1">Reach: {report.reach.toLocaleString()}</span> : null}
      </div>
      {report.highlights ? (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Highlights</p>
          <p className="mt-1 whitespace-pre-line">{report.highlights}</p>
        </div>
      ) : null}
      {report.proofLinks?.length ? (
        <ul className="space-y-1 text-xs">
          {report.proofLinks.map((link) => (
            <li key={link}>
              <a href={link} target="_blank" rel="noreferrer" className="font-semibold text-slate-700 underline-offset-2 hover:underline">
                {link}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {report.proofImages?.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {report.proofImages.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="aspect-square w-full rounded-xl object-cover" />
          ))}
        </div>
      ) : null}
      {report.status === "REVISION_REQUESTED" && report.feedback ? (
        <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">Sponsor asked for changes: {report.feedback}</p>
      ) : null}
      {report.status === "APPROVED" && report.feedback ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Sponsor note: {report.feedback}</p>
      ) : null}
    </div>
  );
}

function ReportForm({ onSubmit, busy, disabled, revision }) {
  const [fields, setFields] = useState({ summary: "", attendance: "", reach: "", highlights: "", proofLinks: "" });
  const [images, setImages] = useState([]);
  const set = (key) => (event) => setFields((prev) => ({ ...prev, [key]: event.target.value }));

  const handleUpload = (res) => {
    const files = Array.isArray(res) ? res : [res];
    const urls = files
      .map((file) => file?.serverData?.url || file?.ufsUrl || file?.url || (file?.key ? `https://utfs.io/f/${file.key}` : null))
      .filter(Boolean);
    if (urls.length === 0) {
      toast.error("Upload finished but the image link was not found");
      return;
    }
    setImages((prev) => [...prev, ...urls].slice(0, 12));
  };

  const submit = (event) => {
    event.preventDefault();
    const formData = new FormData();
    Object.entries(fields).forEach(([key, value]) => formData.append(key, value));
    images.forEach((url) => formData.append("proofImages", url));
    onSubmit(formData);
  };

  return (
    <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl bg-slate-50 p-4">
      {revision ? <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">Sponsor asked for changes: {revision}</p> : null}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">How did the event go? *</label>
        <textarea className={cn(textareaClass, "min-h-[96px]")} value={fields.summary} onChange={set("summary")} maxLength={4000} placeholder="Summary of the event and how the partnership was delivered" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Attendance</label>
          <input className={inputClass} type="number" min={0} value={fields.attendance} onChange={set("attendance")} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Reach (people)</label>
          <input className={inputClass} type="number" min={0} value={fields.reach} onChange={set("reach")} />
        </div>
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">Highlights</label>
        <textarea className={cn(textareaClass, "min-h-[72px]")} value={fields.highlights} onChange={set("highlights")} maxLength={2000} />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">Proof links</label>
        <textarea className={cn(textareaClass, "min-h-[64px]")} value={fields.proofLinks} onChange={set("proofLinks")} placeholder="One link per line" />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">Photos</label>
        {images.length ? (
          <div className="mb-2 grid grid-cols-4 gap-2">
            {images.map((src) => (
              <div key={src} className="relative aspect-square overflow-hidden rounded-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setImages((prev) => prev.filter((item) => item !== src))} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-700">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <UploadButton
          endpoint="serviceImage"
          onClientUploadComplete={handleUpload}
          onUploadError={(error) => toast.error(`Upload failed: ${error.message || "Please try again."}`)}
        />
      </div>
      <button type="submit" disabled={disabled || busy || fields.summary.trim().length < 20} className={primaryButton}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        Send report to sponsor
      </button>
    </form>
  );
}

function ReportReview({ onApprove, onRequestChanges, busy, disabled }) {
  const [asking, setAsking] = useState(false);
  const [feedback, setFeedback] = useState("");
  return (
    <div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
      <p className="text-sm text-slate-700">Review the report above. Approving it completes this part of the order.</p>
      {asking ? (
        <div className="space-y-2">
          <textarea className={cn(textareaClass, "min-h-[72px]")} placeholder="What should the organizer change?" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={2000} />
          <div className="flex gap-2">
            <button type="button" disabled={disabled || busy === "changes" || !feedback.trim()} onClick={() => onRequestChanges(feedback)} className={primaryButton}>
              Send request
            </button>
            <button type="button" onClick={() => setAsking(false)} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled || busy === "approve"} onClick={onApprove} className={primaryButton}>
            {busy === "approve" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Approve report
          </button>
          <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={secondaryButton}>
            Request changes
          </button>
        </div>
      )}
    </div>
  );
}
