"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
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
  DRAFT: "Draft",
  PENDING_APPROVAL: "Awaiting approval",
  PENDING_DEPOSIT: "Awaiting deposit",
  ACTIVE: "Active",
  PARTIALLY_PAID: "Partly paid",
  OVERDUE: "Overdue",
  SUSPENDED: "Paused",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  DISPUTED: "Disputed",
};

export function FlexFinancing() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/flex/plans")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load plans");
        setData(body);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <ClientPageShell
      eyebrow="Payments & Financing"
      title="Payollar Flex"
      description="Deposit and installment plans for campaigns. Figures come from payments that have cleared."
    >
      {!data && !error ? (
        <div className={cn(clientCardClass, "flex items-center gap-2 px-5 py-8 text-sm text-slate-500")}>
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading payment plans
        </div>
      ) : null}
      {error ? (
        <div className={cn(clientCardClass, "px-5 py-8 text-sm text-slate-600")}>{error}</div>
      ) : null}
      {data ? <FinancingBody data={data} /> : null}
    </ClientPageShell>
  );
}

function FinancingBody({ data }) {
  const summary = data.summary;
  if (!data.enabled && data.plans.length === 0) {
    return (
      <div className={cn(clientCardClass, "px-5 py-10")}>
        <p className="text-sm font-medium text-slate-900">Payollar Flex is not available on this account yet.</p>
        <p className="mt-2 text-sm text-slate-500">Campaigns can still be paid in full at checkout.</p>
      </div>
    );
  }
  if (data.plans.length === 0) {
    return (
      <div className={cn(clientCardClass, "px-5 py-10")}>
        <p className="text-sm font-medium text-slate-900">No payment plans yet.</p>
        <p className="mt-2 max-w-md text-sm text-slate-500">
          Choose Payollar Flex at media checkout to pay a deposit and schedule the rest.
          {data.minimumDepositPercent != null
            ? ` Your current minimum deposit is ${data.minimumDepositPercent}%.`
            : ""}
        </p>
      </div>
    );
  }

  const cards = [
    ["Campaign value", cedis(summary.agreedGhs)],
    ["Paid", cedis(summary.paidGhs)],
    ["Outstanding", cedis(summary.outstandingGhs)],
    ["Active plans", String(summary.active)],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className={cn(clientCardClass, "px-4 py-4")}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-semibold tabular-nums text-slate-950">{value}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-slate-500">
        {summary.overdue} overdue · {summary.completed} completed
        {data.minimumDepositPercent != null ? ` · minimum deposit ${data.minimumDepositPercent}%` : ""}
      </p>
      <div className="space-y-3">
        {data.plans.map((plan) => (
          <Link
            key={plan.id}
            href={`/client/financing/${plan.id}`}
            className={cn(clientCardClass, "block px-5 py-4 hover:border-slate-300")}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-slate-950">{plan.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {STATUS[plan.status] || plan.status}
                  {plan.bookingCount > 1 ? ` · ${plan.bookingCount} bookings` : ""}
                </p>
              </div>
              <p className="text-sm tabular-nums text-slate-700">
                {cedis(plan.paidGhs)} of {cedis(plan.agreedGhs)}
              </p>
            </div>
            <Progress label="Paid" value={plan.paidPercent} />
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Next {plan.nextInstallmentGhs != null ? cedis(plan.nextInstallmentGhs) : "—"}</span>
              <span>Due {dateLabel(plan.nextDueOn)}</span>
              <span>
                {plan.authorizedCount} of {plan.milestoneCount} activities authorized
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Progress({ label, value }) {
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-[11px] text-slate-500">
        <span>{label}</span>
        <span className="tabular-nums">{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-slate-900" style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  );
}
