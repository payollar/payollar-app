"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CalendarRange, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function cedis(value) {
  return `GH₵ ${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function dateLabel(value) {
  if (!value) return "Before launch";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  if (!year || !month || !day) return "Before launch";
  return `${Number(day)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(month) - 1]} ${year}`;
}

function appliedPercent(quote) {
  const agreed = quote?.flex?.agreedPesewas || 0;
  const deposit = quote?.flex?.depositPesewas || 0;
  if (agreed <= 0) return null;
  return Math.round((deposit * 100) / agreed);
}

const FREQUENCIES = [
  { value: "WEEKLY", label: "Weekly", icon: Calendar },
  { value: "BIWEEKLY", label: "Biweekly", icon: CalendarRange },
  { value: "MONTHLY", label: "Monthly", icon: Calendar },
  { value: "MILESTONE", label: "Milestone", icon: Flag, disabled: true },
];

const DEPOSIT_MARKS = [20, 40, 60, 80, 100];
const DURATION_OPTIONS = [1, 2, 4, 8, 12, 16];

function lineShare(line, agreedPesewas) {
  if (!agreedPesewas) return 0;
  return Math.round((line.principalPesewas * 100) / agreedPesewas);
}

function quotePayload(bookings, { frequency, depositPercent, durationWeeks }) {
  const starts = bookings.map((booking) => booking.startsOn || booking.campaignStart).filter(Boolean).sort();
  const ends = bookings.map((booking) => booking.endsOn || booking.campaignEnd).filter(Boolean).sort();
  return {
    frequency,
    depositPercent: Number(depositPercent),
    startsOn: starts[0] || null,
    endsOn: ends[ends.length - 1] || null,
    durationWeeks: starts[0] ? undefined : Number(durationWeeks) || 4,
    bookings: bookings.map((booking, index) => ({
      key: booking.id || booking.key || `booking-${index + 1}`,
      title: booking.title || booking.mediaCampaignName || booking.rateCardTitle || "Booking",
      total: booking.total ?? booking.agreedGhs,
      rateCardId: booking.rateCardId || null,
      agencyId: booking.agencyId || null,
      mediaType: booking.mediaType || booking.channel || null,
      startsOn: booking.startsOn || booking.campaignStart || null,
      endsOn: booking.endsOn || booking.campaignEnd || null,
      dayCount: Number(booking.dayCount) || null,
    })),
  };
}

/**
 * Pay in Full stays on the existing checkout. Payollar Flex appears only when the flag is on.
 */
export function FlexPaymentOptions({
  bookings = [],
  onPayInFull,
  busy = false,
  disabled = false,
  payLabel = "Pay in full",
  className,
}) {
  const [enabled, setEnabled] = useState(false);
  const [method, setMethod] = useState("FULL");
  const [planOpen, setPlanOpen] = useState(false);
  const [frequency, setFrequency] = useState("WEEKLY");
  const [depositPercent, setDepositPercent] = useState(40);
  const [durationWeeks, setDurationWeeks] = useState(4);
  const [accepted, setAccepted] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [paying, setPaying] = useState(false);
  const depositKey = useRef("");
  const bookingKey = JSON.stringify(
    bookings.map((booking) => [
      booking.id || booking.key || booking.mediaCampaignName,
      booking.total,
      booking.campaignStart || booking.startsOn,
      booking.rateCardId,
    ])
  );

  const hasDates = useMemo(
    () => bookings.some((booking) => booking.startsOn || booking.campaignStart),
    [bookings]
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/flex/config")
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled && data?.enabled) setEnabled(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    depositKey.current = crypto.randomUUID();
  }, [bookingKey, frequency, depositPercent, durationWeeks]);

  useEffect(() => {
    if (!enabled || !planOpen || disabled || bookings.length === 0) return undefined;
    const handle = setTimeout(async () => {
      setQuoting(true);
      setQuoteError("");
      try {
        const response = await fetch("/api/flex/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(quotePayload(bookings, { frequency, depositPercent, durationWeeks })),
        });
        const data = await response.json();
        if (response.status === 401) {
          setQuote(null);
          setQuoteError("Sign in as a client to see a payment plan.");
          return;
        }
        if (!response.ok) {
          setQuote(null);
          setQuoteError(data.error || "Could not build a payment plan");
          return;
        }
        setQuote(data);
      } catch {
        setQuote(null);
        setQuoteError("Could not build a payment plan");
      } finally {
        setQuoting(false);
      }
    }, 350);
    return () => clearTimeout(handle);
  }, [enabled, planOpen, frequency, depositPercent, durationWeeks, disabled, bookingKey]);

  const payDeposit = async () => {
    if (!accepted) {
      toast.error("Accept the payment terms to continue");
      return;
    }
    setPaying(true);
    try {
      const response = await fetch("/api/flex/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...quotePayload(bookings, { frequency, depositPercent, durationWeeks }),
          idempotencyKey: depositKey.current || crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (response.status === 401) {
        toast.error("Sign in as a client to continue");
        return;
      }
      if (!response.ok || !data.planId) {
        toast.error(data.error || "Could not send this plan");
        return;
      }
      toast.success("Sent to the station. You can pay after they accept it.");
      window.location.href = `/client/financing/${data.planId}`;
    } catch {
      toast.error("Could not send this plan");
      setPaying(false);
    }
  };

  if (!enabled) {
    return (
      <Button type="button" onClick={onPayInFull} disabled={disabled || busy} className={className}>
        {busy ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Starting checkout…
          </>
        ) : (
          payLabel
        )}
      </Button>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 items-stretch gap-2">
        {[
          ["FULL", "Pay in full", "One payment"],
          ["FLEX", "Payollar Flex", "Installment"],
        ].map(([value, label, detail]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMethod(value);
              setPlanOpen(value === "FLEX");
            }}
            className={cn(
              "flex min-h-[4.25rem] items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-left text-slate-700",
              method === value ? "border-slate-950" : "border-slate-200"
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-5 text-slate-950">{label}</span>
              <span className="mt-0.5 block text-xs leading-4 text-slate-500">{detail}</span>
            </span>
            <span
              aria-hidden
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                method === value ? "border-slate-950" : "border-slate-300"
              )}
            >
              {method === value ? <span className="h-2 w-2 rounded-full bg-slate-950" /> : null}
            </span>
          </button>
        ))}
      </div>

      {method === "FULL" ? (
        <Button type="button" onClick={onPayInFull} disabled={disabled || busy} className={className}>
          {busy ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Starting checkout…
          </>
        ) : (
          payLabel
        )}
        </Button>
      ) : null}

      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-slate-200 bg-white text-slate-950 sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-slate-950">Build your payment plan</DialogTitle>
            <DialogDescription className="text-slate-500">
              Set the deposit and schedule. The station accepts it before you pay.
            </DialogDescription>
          </DialogHeader>
          <FlexPlanBuilder
            frequency={frequency}
            setFrequency={(value) => {
              setFrequency(value);
              setAccepted(false);
            }}
            depositPercent={depositPercent}
            setDepositPercent={(value) => {
              setDepositPercent(value);
              setAccepted(false);
            }}
            durationWeeks={durationWeeks}
            setDurationWeeks={(value) => {
              setDurationWeeks(value);
              setAccepted(false);
            }}
            hasDates={hasDates}
            quote={quote}
            quoteError={quoteError}
            quoting={quoting}
            accepted={accepted}
            setAccepted={setAccepted}
            paying={paying}
            disabled={disabled}
            onPay={payDeposit}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FlexPlanBuilder({
  frequency,
  setFrequency,
  depositPercent,
  setDepositPercent,
  durationWeeks,
  setDurationWeeks,
  hasDates,
  quote,
  quoteError,
  quoting,
  accepted,
  setAccepted,
  paying,
  disabled,
  onPay,
}) {
  const applied = appliedPercent(quote);
  const agreed = quote?.flex?.agreedPesewas || 0;
  const schedule = quote?.flex?.schedule || [];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-950">Initial deposit</span>
            <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 text-sm font-semibold tabular-nums text-[#0055ff]">
              {depositPercent}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            step={5}
            value={depositPercent}
            onChange={(event) => setDepositPercent(Number(event.target.value))}
            className="mt-4 w-full accent-[#0055ff]"
            aria-label="Initial deposit"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            {DEPOSIT_MARKS.map((mark) => (
              <span key={mark} className={mark === depositPercent ? "font-semibold text-[#0055ff]" : ""}>
                {mark}%
              </span>
            ))}
          </div>
          {quote?.flex?.depositAdjusted && applied != null ? (
            <p className="mt-2 text-xs text-slate-500">The lowest deposit for this campaign is {applied}%.</p>
          ) : null}
        </div>

        <div>
          <p className="text-sm font-medium text-slate-950">Payment frequency</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FREQUENCIES.map((item) => {
              const Icon = item.icon;
              const selected = frequency === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  disabled={item.disabled}
                  title={item.disabled ? "Milestone plans are not available yet" : undefined}
                  onClick={() => setFrequency(item.value)}
                  className={cn(
                    "flex h-11 items-center justify-center gap-1.5 rounded-full border text-sm",
                    selected
                      ? "border-[#0055ff] bg-[#0055ff] text-white"
                      : "border-slate-200 bg-white text-slate-700",
                    item.disabled && "cursor-not-allowed bg-slate-50 text-slate-400 opacity-70"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <span className="text-sm font-medium text-slate-950">Campaign</span>
          {hasDates ? (
            <span className="text-sm tabular-nums text-slate-600">
              {quote?.durationWeeks
                ? `${quote.durationWeeks} week${quote.durationWeeks === 1 ? "" : "s"}`
                : "—"}
            </span>
          ) : (
            <select
              value={durationWeeks}
              onChange={(event) => setDurationWeeks(Number(event.target.value))}
              aria-label="Campaign length"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
            >
              {DURATION_OPTIONS.map((weeks) => (
                <option key={weeks} value={weeks}>
                  {weeks} week{weeks === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <aside className="rounded-2xl border border-[#0055ff]/15 bg-[#f5f8ff] p-4">
        <p className="text-sm font-semibold text-slate-950">Your payment plan</p>
        {quoting ? (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Calculating
          </p>
        ) : null}
        {quoteError ? <p className="mt-4 text-sm text-slate-600">{quoteError}</p> : null}
        {quote && !quote.flex?.eligible ? (
          <p className="mt-4 text-sm text-slate-600">
            These bookings need to be paid in full. A station has to accept Payollar Flex before a plan can start.
          </p>
        ) : null}
        {quote?.flex?.eligible ? (
          <>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-[#0055ff]">{cedis(quote.flex.agreedGhs)}</p>
            <p className="text-xs text-slate-500">Campaign value</p>
            <div className="mt-3 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#dbe6ff]">
                <div className="h-full rounded-full bg-[#0055ff]" style={{ width: `${Math.min(100, applied || 0)}%` }} />
              </div>
              <span className="text-xs font-medium tabular-nums text-[#0055ff]">{applied}% now</span>
            </div>
            <ol className="mt-4 space-y-3">
              {schedule.map((line, index) => (
                <li key={line.sequence} className="flex gap-2.5">
                  <span className="flex flex-col items-center">
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px]",
                        index === 0 ? "border-[#0055ff] bg-[#0055ff] text-white" : "border-slate-300 bg-white"
                      )}
                    >
                      {index === 0 ? "✓" : ""}
                    </span>
                    {index < schedule.length - 1 ? <span className="mt-1 w-px flex-1 bg-[#dbe6ff]" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 pb-1">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-900">
                        {index === 0 ? "Initial deposit" : line.label}
                      </span>
                      <span className="tabular-nums text-slate-950">{cedis(line.principalGhs)}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
                      {lineShare(line, agreed)}% · {index === 0 ? "Due now" : dateLabel(line.dueOn)}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
                      You pay {cedis(line.chargeGhs)} including fees
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            {quote.fullPay?.length ? (
              <p className="mt-3 text-xs text-slate-500">
                {quote.fullPay.length} booking{quote.fullPay.length === 1 ? "" : "s"} stay on pay in full.
              </p>
            ) : null}
          </>
        ) : null}

        <label className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-600">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 accent-[#0055ff]"
          />
          I accept this schedule. The station reviews it before any payment is collected.
        </label>
        <Button
          type="button"
          onClick={onPay}
          disabled={disabled || paying || quoting || !quote?.flex?.eligible || !accepted}
          className="mt-3 h-11 w-full rounded-full bg-[#0055ff] text-white hover:bg-[#0046d4] disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100"
        >
          {paying ? "Sending…" : "Send for approval"}
        </Button>
      </aside>
    </div>
  );
}
