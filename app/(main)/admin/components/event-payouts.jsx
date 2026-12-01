"use client";

import { useEffect, useState, useTransition } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { listEventPayouts, releaseEventPayout } from "@/actions/events";
import { formatGhs } from "@/lib/events";
import { cn } from "@/lib/utils";

const inputClass =
  "h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";

function StatusPill({ row }) {
  const meta = row.releasedAt
    ? { label: "Released", className: "border-emerald-200 bg-emerald-50 text-emerald-700" }
    : row.readyToRelease
      ? { label: "Ready to release", className: "border-amber-200 bg-amber-50 text-amber-700" }
      : { label: "Held, work in progress", className: "border-slate-200 bg-slate-50 text-slate-600" };
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>
      {meta.label}
    </span>
  );
}

function ReleaseForm({ row, onDone }) {
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = (event) => {
    event.preventDefault();
    const formData = new FormData();
    formData.append("reference", reference);
    formData.append("note", note);
    startTransition(async () => {
      try {
        await releaseEventPayout(row.id, formData);
        toast.success("Marked as paid out to the organizer");
        onDone();
      } catch (error) {
        toast.error(error.message || "Could not release the payout");
      }
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <input
        className={inputClass}
        placeholder="Transfer reference (required)"
        value={reference}
        onChange={(event) => setReference(event.target.value)}
        maxLength={120}
        required
      />
      <input
        className={inputClass}
        placeholder="Note (optional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
      />
      <button
        type="submit"
        disabled={isPending || !reference.trim()}
        className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
      >
        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        Mark paid out
      </button>
    </form>
  );
}

/** Sponsor payments Payollar holds, and the manual payout to each organizer. */
export function EventPayouts() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  const load = () =>
    listEventPayouts()
      .then((result) => {
        setRows(result);
        setError(null);
      })
      .catch((err) => setError(err.message || "Could not load payouts"));

  useEffect(() => {
    load();
  }, []);

  return (
    <section className="mt-8 rounded-[22px] border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Sponsor payments held by Payollar</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pay each organizer manually by bank or mobile money once the order is complete, then record the transfer reference.
          </p>
        </div>
      </div>

      {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
      {!error && rows === null ? <p className="mt-4 text-sm text-slate-500">Loading payments…</p> : null}
      {rows && rows.length === 0 ? <p className="mt-4 text-sm text-slate-500">No sponsor payments yet.</p> : null}

      {rows && rows.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-950">{row.eventTitle}</p>
                  <StatusPill row={row} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {row.partnerName} paid {row.organizerName} · received {format(new Date(row.paidAt), "MMM d, yyyy")}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-600">
                  Cash to organizer {formatGhs(row.cashAmount)} · Platform fee {formatGhs(row.platformFee)} · Processing {formatGhs(row.processingFee)}
                </p>
                {row.paystackReference ? (
                  <p className="mt-1 font-mono text-[11px] text-slate-400">Paystack: {row.paystackReference}</p>
                ) : null}
                {row.releasedAt ? (
                  <p className="mt-1 text-xs text-slate-600">
                    Paid out {format(new Date(row.releasedAt), "MMM d, yyyy")} · Reference: <span className="font-mono">{row.releaseReference}</span>
                  </p>
                ) : null}
              </div>

              {row.readyToRelease ? (
                <ReleaseForm row={row} onDone={load} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
