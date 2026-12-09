"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

function PlanSummary({ quote }) {
  const schedule = quote.flex.schedule || [];
  const first = schedule[0];
  const applied = appliedPercent(quote);
  const singlePayment = schedule.length <= 1;
  const feeGhs = first
    ? Math.max(0, ((first.chargePesewas || 0) - (first.principalPesewas || 0)) / 100)
    : 0;

  return (
    <div className="space-y-2">
      {quote.flex.depositAdjusted && applied != null ? (
        <p className="rounded-xl bg-white px-3 py-2 text-xs leading-5 text-slate-600">
          {`The lowest deposit for this campaign is ${applied}%.`}
        </p>
      ) : null}

      {singlePayment && first ? (
        <div className="rounded-xl bg-white px-3 py-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">You pay now</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-950">{cedis(first.chargeGhs)}</p>
            </div>
            <p className="text-right text-xs text-slate-500">{dateLabel(first.dueOn)}</p>
          </div>
          <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Toward the campaign</dt>
              <dd className="tabular-nums text-slate-900">{cedis(first.principalGhs)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Fees</dt>
              <dd className="tabular-nums text-slate-900">{cedis(feeGhs)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl bg-white">
          {schedule.map((line, index) => (
            <li key={line.sequence} className="px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-slate-900">{index === 0 ? "Deposit now" : line.label}</span>
                <span className="font-medium tabular-nums text-slate-950">{cedis(line.chargeGhs)}</span>
              </div>
              <div className="mt-0.5 flex justify-between gap-3 text-[11px] text-slate-500">
                <span>{dateLabel(line.dueOn)}</span>
                <span className="tabular-nums">{cedis(line.principalGhs)} toward the campaign</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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
    if (!enabled || method !== "FLEX" || disabled || bookings.length === 0) return undefined;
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
  }, [enabled, method, frequency, depositPercent, durationWeeks, disabled, bookingKey]);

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
      if (!response.ok || !data.authorizationUrl) {
        toast.error(data.error || "Could not start the deposit");
        return;
      }
      window.location.href = data.authorizationUrl;
    } catch {
      toast.error("Could not start the deposit");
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
          ["FLEX", "Payollar Flex", "Deposit first"],
        ].map(([value, label, detail]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMethod(value)}
            className={cn(
              "flex min-h-[4.25rem] flex-col justify-center rounded-2xl border px-3 py-2.5 text-left",
              method === value
                ? "border-slate-950 bg-slate-950 text-white"
                : "border-slate-200 bg-white text-slate-700"
            )}
          >
            <span className="block text-sm font-semibold leading-5">{label}</span>
            <span className={cn("mt-0.5 block text-xs leading-4", method === value ? "text-slate-300" : "text-slate-500")}>
              {detail}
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
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <label className="block text-xs font-medium text-slate-500">
            Frequency
            <select
              value={frequency}
              onChange={(event) => {
              setFrequency(event.target.value);
              setAccepted(false);
            }}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="BIWEEKLY">Every two weeks</option>
              <option value="MONTHLY">Monthly</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Deposit {depositPercent}%
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={depositPercent}
              onChange={(event) => {
                setDepositPercent(Number(event.target.value));
                setAccepted(false);
              }}
              className="mt-2 w-full accent-slate-950"
            />
          </label>
          {hasDates ? null : (
            <label className="block text-xs font-medium text-slate-500">
              Campaign length (weeks)
              <input
                type="number"
                min={1}
                max={26}
                value={durationWeeks}
                onChange={(event) => setDurationWeeks(Number(event.target.value))}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900"
              />
            </label>
          )}

          {quoteError ? <p className="text-xs text-slate-600">{quoteError}</p> : null}
          {quoting ? (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Calculating the schedule
            </p>
          ) : null}

          {quote?.flex?.eligible ? (
            <PlanSummary quote={quote} />
          ) : null}

          {quote && !quote.flex?.eligible ? (
            <p className="text-xs text-slate-600">
              These bookings need to be paid in full. A station has to accept Payollar Flex before a plan can start.
            </p>
          ) : null}

          {quote?.fullPay?.length ? (
            <p className="text-xs text-slate-600">
              {quote.fullPay.length} booking{quote.fullPay.length === 1 ? "" : "s"} still need full payment and are not included in this deposit.
            </p>
          ) : null}

          <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 accent-slate-950"
            />
            {quote?.flex?.schedule?.length > 1
              ? "I accept this schedule. Each later payment is collected before the activity it covers."
              : "I accept this charge. It covers the campaign value shown above, plus fees."}
          </label>
          {!accepted && quote?.flex?.eligible ? (
            <p className="text-xs text-slate-500">Tick the box to continue to payment.</p>
          ) : null}
          <Button
            type="button"
            onClick={payDeposit}
            disabled={disabled || paying || quoting || !quote?.flex?.eligible || !accepted}
            className={cn(
              "h-11 w-full rounded-full bg-slate-950 text-white hover:bg-slate-800",
              "disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100"
            )}
          >
            {paying
              ? "Opening payment…"
              : quote?.flex?.schedule?.length > 1
                ? `Pay deposit ${quote?.flex?.schedule?.[0] ? cedis(quote.flex.schedule[0].chargeGhs) : ""}`
                : `Pay ${quote?.flex?.schedule?.[0] ? cedis(quote.flex.schedule[0].chargeGhs) : ""}`}
          </Button>
        </div>
      )}
    </div>
  );
}
