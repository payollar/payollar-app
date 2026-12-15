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

const PLAN_COPY = {
  DRAFT: ["Draft", "This plan is not open yet."],
  PENDING_APPROVAL: ["Waiting for the station", "The deposit stays closed until they accept."],
  PENDING_DEPOSIT: ["Ready to pay", "The station accepted this plan. Pay the deposit to start."],
  ACTIVE: ["In progress", "Each later payment is due before the activity it covers."],
  PARTIALLY_PAID: ["In progress", "Each later payment is due before the activity it covers."],
  OVERDUE: ["Paused", "An installment is overdue. Weeks that are not funded stay on hold."],
  SUSPENDED: ["Paused", "An installment is overdue. Weeks that are not funded stay on hold."],
  COMPLETED: ["Paid", "The campaign balance is cleared."],
  CANCELLED: ["Closed", "This plan is no longer collecting payments."],
  DISPUTED: ["In review", "Payments on this plan are on hold."],
};

const APPROVAL = {
  PENDING: "Waiting",
  ACCEPTED: "Accepted",
  NEGOTIATING: "Counter-offer",
  DECLINED: "Declined",
};

function scheduleTitle(line) {
  if (line.kind === "DEPOSIT") return "Deposit";
  if (line.kind === "SETTLEMENT") return "Settlement";
  return "Installment";
}

function planSummary(plan) {
  const frequency = { WEEKLY: "Weekly", BIWEEKLY: "Every two weeks", MONTHLY: "Monthly", MILESTONE: "Milestone" }[plan.frequency];
  return [frequency, `${cedis(plan.agreedGhs)} campaign`].filter(Boolean).join(" · ");
}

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

  const copy = PLAN_COPY[plan?.status] || ["Payment plan", ""];
  const showProgress = plan && !["PENDING_APPROVAL", "DRAFT", "CANCELLED"].includes(plan.status);
  const activityPercent = plan?.milestoneCount ? Math.round((plan.authorizedCount * 100) / plan.milestoneCount) : 0;

  return (
    <ClientPageShell
      eyebrow="Payments & Financing"
      title={plan?.title || "Payment plan"}
      description={plan ? planSummary(plan) : "Payment progress and delivery are tracked separately."}
      actions={
        <Button asChild variant="outline" className="rounded-full bg-white">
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
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#0055ff]/15 bg-[#f5f8ff] px-5 py-4">
              <p className="text-sm font-semibold text-[#0055ff]">{copy[0]}</p>
              <p className="mt-1 text-sm text-slate-600">{copy[1]}</p>
            </section>

            <section className={cn(clientCardClass, "grid gap-4 px-5 py-5 sm:grid-cols-3")}>
              <Stat label="Paid" value={cedis(plan.paidGhs)} />
              <Stat label="Campaign" value={cedis(plan.agreedGhs)} />
              <Stat label="Remaining" value={cedis(plan.outstandingGhs)} />
              {showProgress ? (
                <div className="sm:col-span-3">
                  <Meter label="Payments cleared" value={plan.paidPercent} hint={`${cedis(plan.scheduledToDateGhs)} scheduled by today`} />
                  <Meter
                    label="Activities authorized"
                    value={activityPercent}
                    hint={`${plan.completedCount} completed · ${plan.milestoneCount - plan.authorizedCount} still awaiting funding`}
                  />
                </div>
              ) : null}
            </section>

            <section className={cn(clientCardClass, "px-5 py-5")}>
              <h2 className="text-sm font-semibold text-slate-950">Schedule</h2>
              <ol className="mt-4 space-y-4">
                {plan.schedule.map((line, index) => (
                  <li key={line.id} className="flex gap-3">
                    <span className="flex flex-col items-center">
                      <span
                        className={cn(
                          "mt-0.5 h-2.5 w-2.5 rounded-full",
                          line.status === "PAID" ? "bg-[#0055ff]" : index === 0 ? "bg-[#0055ff]" : "bg-slate-300"
                        )}
                      />
                      {index < plan.schedule.length - 1 ? <span className="mt-1 w-px flex-1 bg-slate-200" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-1 items-start justify-between gap-3 pb-1">
                      <span>
                        <span className="block text-sm font-medium text-slate-950">{scheduleTitle(line)}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {dateLabel(line.dueOn)} · {STATUS[line.status] || line.status}
                        </span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block text-sm font-medium text-slate-950">{cedis(line.amountGhs)}</span>
                        {line.paidGhs > 0 ? (
                          <span className="text-xs text-slate-400">{cedis(line.paidGhs)} paid</span>
                        ) : null}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className={cn(clientCardClass, "px-5 py-5")}>
              <h2 className="text-sm font-semibold text-slate-950">Bookings</h2>
              <div className="mt-3 space-y-4">
                {plan.bookings.map((booking) => (
                  <div key={booking.id} className="rounded-xl bg-slate-50 px-3 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-950">{booking.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{cedis(booking.agreedGhs)}</p>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                        {booking.fullPayRequired
                          ? "Pay in full"
                          : APPROVAL[booking.approval?.status] || STATUS[booking.fundingStatus] || "Waiting"}
                      </span>
                    </div>
                    {booking.fullPayRequired ? (
                      <p className="mt-2 text-xs leading-5 text-slate-600">
                        The station declined Flex. Pay the remaining {cedis(booking.remainderGhs)} in full from the cart or rate card.
                      </p>
                    ) : null}
                    {booking.approval?.status === "NEGOTIATING" ? (
                      <div className="mt-3 text-xs leading-5 text-slate-600">
                        <p>
                          Counter-offer: {booking.approval.depositPercent}% deposit
                          {booking.approval.frequency ? ` · ${booking.approval.frequency.toLowerCase()}` : ""}
                          {booking.approval.note ? ` · ${booking.approval.note}` : ""}
                        </p>
                        <p className="mt-1">This replaces the schedule before a payment starts, and only when the plan has one booking.</p>
                        <div className="mt-2 flex gap-2">
                          <Button type="button" className="h-8 rounded-full bg-[#0055ff] hover:bg-[#0046d4]" onClick={() => counter(booking.approval.id, "ACCEPT")}>
                            Accept terms
                          </Button>
                          <Button type="button" variant="outline" className="h-8 rounded-full bg-white" onClick={() => counter(booking.approval.id, "DECLINE")}>
                            Keep current terms
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    <ul className="mt-3 space-y-2">
                      {booking.milestones.map((milestone) => (
                        <li key={milestone.id} className="flex items-center justify-between gap-3 text-xs">
                          <span className="text-slate-700">
                            {milestone.label}
                            {milestone.pauseInstructed ? " · paused" : ""}
                          </span>
                          <span className="text-right text-slate-500">
                            <span className="block tabular-nums">{cedis(milestone.fundedGhs)} of {cedis(milestone.amountGhs)}</span>
                            <span>{STATUS[milestone.status] || milestone.status}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            {plan.payments.length > 0 ? (
              <section className={cn(clientCardClass, "px-5 py-5")}>
                <h2 className="text-sm font-semibold text-slate-950">Payments received</h2>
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
              </section>
            ) : null}
          </div>

          <aside className={cn(clientCardClass, "h-fit px-5 py-5 lg:sticky lg:top-4")}>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Next step</p>
            <p className="mt-2 text-sm font-semibold text-slate-950">{copy[0]}</p>
            {plan.nextInstallmentGhs != null ? (
              <>
                <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-950">{cedis(plan.nextInstallmentGhs)}</p>
                <p className="mt-1 text-xs text-slate-500">Due {dateLabel(plan.nextDueOn)}</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-600">Nothing left to collect.</p>
            )}
            {plan.status === "PENDING_APPROVAL" ? (
              <p className="mt-4 text-sm leading-6 text-slate-600">{copy[1]}</p>
            ) : plan.outstandingGhs > 0 ? (
              <div className="mt-4 space-y-2">
                <Button
                  type="button"
                  className="h-10 w-full rounded-full bg-[#0055ff] hover:bg-[#0046d4]"
                  disabled={Boolean(paying)}
                  onClick={() => pay("INSTALLMENT")}
                >
                  {paying === "INSTALLMENT" ? "Opening…" : plan.status === "PENDING_DEPOSIT" ? "Pay deposit" : "Pay next installment"}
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
                  className="space-y-2 border-t border-slate-100 pt-3"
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

function Stat({ label, value }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">{value}</p>
    </div>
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
        <div className="h-full rounded-full bg-[#0055ff]" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}
