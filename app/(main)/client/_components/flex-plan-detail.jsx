"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ClientPageShell, clientCardClass } from "./client-page-shell";
import { cn } from "@/lib/utils";

function cedis(value) {
  return `GH₵ ${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function dateLabel(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const STATUS = {
  SCHEDULED: "Scheduled",
  DUE: "Due",
  PROCESSING: "Processing",
  PARTIALLY_PAID: "Partly paid",
  PAID: "Paid",
  FAILED: "Failed",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
  UNFUNDED: "Unfunded",
  PARTIALLY_FUNDED: "Partly funded",
  FULLY_FUNDED: "Funded",
  AWAITING_FUNDING: "Awaiting funding",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  PAUSED: "Paused",
};

export function FlexPlanDetail({ planId }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState("");
  const [paying, setPaying] = useState("");

  const load = () => {
    fetch(`/api/flex/plans/${planId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load this plan");
        setPlan(body);
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, [planId]);

  const counter = async (approvalId, action) => {
    try {
      const response = await fetch(`/api/flex/plans/${planId}/counter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalId, action }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Could not update the terms");
        return;
      }
      toast.success(action === "ACCEPT" ? "New terms saved" : "Current terms kept");
      load();
    } catch {
      toast.error("Could not update the terms");
    }
  };

  const pay = async (kind, principalPesewas) => {
    setPaying(kind);
    try {
      const response = await fetch("/api/flex/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          kind,
          principalPesewas,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.authorizationUrl) {
        toast.error(data.error || "Could not start the payment");
        setPaying("");
        return;
      }
      window.location.href = data.authorizationUrl;
    } catch {
      toast.error("Could not start the payment");
      setPaying("");
    }
  };

  return (
    <ClientPageShell
      eyebrow="Payments & Financing"
      title={plan?.title || "Payment plan"}
      description="Payment progress and delivery authorization are tracked separately."
      actions={
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/client/financing">All plans</Link>
        </Button>
      }
    >
      {!plan && !error ? (
        <div className={cn(clientCardClass, "flex items-center gap-2 px-5 py-8 text-sm text-slate-500")}>
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading plan
        </div>
      ) : null}
      {error ? <div className={cn(clientCardClass, "px-5 py-8 text-sm text-slate-600")}>{error}</div> : null}
      {plan ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            <section className={cn(clientCardClass, "px-5 py-5")}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Paid</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                    {cedis(plan.paidGhs)}
                  </p>
                </div>
                <p className="text-sm text-slate-500">of {cedis(plan.agreedGhs)}</p>
              </div>
              <Meter label="Payments cleared" value={plan.paidPercent} hint={`${cedis(plan.scheduledToDateGhs)} scheduled by today`} />
              <Meter
                label="Activities authorized"
                value={plan.milestoneCount ? Math.round((plan.authorizedCount * 100) / plan.milestoneCount) : 0}
                hint={`${plan.completedCount} completed · ${plan.milestoneCount - plan.authorizedCount} still awaiting funding`}
              />
            </section>

            <section className={cn(clientCardClass, "px-5 py-5")}>
              <h2 className="text-sm font-semibold text-slate-950">Schedule</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {plan.schedule.map((line) => (
                  <li key={line.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span>
                      <span className="block font-medium text-slate-900">Payment {line.sequence}</span>
                      <span className="text-xs text-slate-500">
                        {dateLabel(line.dueOn)} · {STATUS[line.status] || line.status}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block text-slate-950">{cedis(line.amountGhs)}</span>
                      <span className="text-xs text-slate-400">{cedis(line.paidGhs)} paid</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={cn(clientCardClass, "px-5 py-5")}>
              <h2 className="text-sm font-semibold text-slate-950">Bookings</h2>
              <div className="mt-3 space-y-4">
                {plan.bookings.map((booking) => (
                  <div key={booking.id}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="font-medium text-slate-900">{booking.title}</p>
                      <p className="text-xs text-slate-500">{STATUS[booking.fundingStatus] || booking.fundingStatus}</p>
                    </div>
                    {booking.fullPayRequired ? (
                      <p className="mt-1 text-xs text-slate-600">
                        The station declined Flex. Pay the remaining {cedis(booking.remainderGhs)} in full from the cart or rate card.
                      </p>
                    ) : null}
                    {booking.approval?.status === "NEGOTIATING" ? (
                      <div className="mt-2 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-600">
                        <p>
                          Counter-offer: {booking.approval.depositPercent}% deposit
                          {booking.approval.frequency ? ` · ${booking.approval.frequency.toLowerCase()}` : ""}
                          {booking.approval.note ? ` · ${booking.approval.note}` : ""}
                        </p>
                        <p className="mt-1">This replaces the schedule only before a payment starts, and only when the plan has one booking.</p>
                        <div className="mt-2 flex gap-2">
                          <Button type="button" className="h-8 rounded-full bg-slate-950" onClick={() => counter(booking.approval.id, "ACCEPT")}>
                            Accept terms
                          </Button>
                          <Button type="button" variant="outline" className="h-8 rounded-full" onClick={() => counter(booking.approval.id, "DECLINE")}>
                            Keep current terms
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    <ul className="mt-2 space-y-1">
                      {booking.milestones.map((milestone) => (
                        <li key={milestone.id} className="flex justify-between gap-3 text-xs text-slate-500">
                          <span>
                            {milestone.label}
                            {milestone.pauseInstructed ? " · paused" : ""}
                          </span>
                          <span className="tabular-nums">
                            {cedis(milestone.fundedGhs)} / {cedis(milestone.amountGhs)} · {STATUS[milestone.status] || milestone.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <section className={cn(clientCardClass, "px-5 py-5")}>
              <h2 className="text-sm font-semibold text-slate-950">Payments received</h2>
              {plan.payments.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No cleared payments yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {plan.payments.map((payment) => (
                    <li key={payment.id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>
                        <span className="block text-slate-900">{payment.kind === "DEPOSIT" ? "Deposit" : payment.kind === "SETTLEMENT" ? "Settlement" : "Installment"}</span>
                        <span className="text-xs text-slate-500">{dateLabel(payment.verifiedAt)}</span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block text-slate-950">{cedis(payment.chargeGhs)}</span>
                        <span className="text-xs text-slate-400">{cedis(payment.principalGhs)} toward the campaign</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className={cn(clientCardClass, "h-fit px-5 py-5")}>
            <p className="text-xs text-slate-500">Outstanding</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">{cedis(plan.outstandingGhs)}</p>
            <p className="mt-2 text-xs text-slate-500">
              Next {plan.nextInstallmentGhs != null ? cedis(plan.nextInstallmentGhs) : "—"} · {dateLabel(plan.nextDueOn)}
            </p>
            {plan.outstandingGhs > 0 ? (
              <div className="mt-4 space-y-2">
                <Button
                  type="button"
                  className="h-10 w-full rounded-full bg-slate-950"
                  disabled={Boolean(paying)}
                  onClick={() => pay("INSTALLMENT")}
                >
                  {paying === "INSTALLMENT" ? "Opening…" : "Pay next installment"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full rounded-full"
                  disabled={Boolean(paying)}
                  onClick={() => pay("SETTLEMENT")}
                >
                  {paying === "SETTLEMENT" ? "Opening…" : "Settle balance"}
                </Button>
                <form
                  className="space-y-2 pt-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const pesewas = Math.round(Number(partial) * 100);
                    if (!Number.isInteger(pesewas) || pesewas <= 0) {
                      toast.error("Enter an amount in cedis");
                      return;
                    }
                    pay("PARTIAL", pesewas);
                  }}
                >
                  <input
                    inputMode="decimal"
                    value={partial}
                    onChange={(event) => setPartial(event.target.value)}
                    placeholder="Other amount (GH₵)"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                  <Button type="submit" variant="outline" className="h-10 w-full rounded-full" disabled={Boolean(paying)}>
                    {paying === "PARTIAL" ? "Opening…" : "Pay this amount"}
                  </Button>
                </form>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600">This plan is paid.</p>
            )}
          </aside>
        </div>
      ) : null}
    </ClientPageShell>
  );
}

function Meter({ label, value, hint }) {
  return (
    <div className="mt-4">
      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span>{label}</span>
        <span className="tabular-nums">{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-slate-900" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}
