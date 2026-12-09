"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const card = "rounded-2xl border border-slate-200 bg-white";

function cedis(value) {
  return `GH₵ ${Number(value || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function AdminFlex() {
  const [policy, setPolicy] = useState(null);
  const [plans, setPlans] = useState(null);
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState({ status: "", clientId: "", agencyId: "", creatorId: "", from: "", to: "", overdue: false });
  const [reversal, setReversal] = useState({ amountGhs: "", memo: "" });
  const [clientHold, setClientHold] = useState({ email: "", flexBlocked: false, category: "", note: "" });
  const [partner, setPartner] = useState({
    agencyId: "",
    creatorId: "",
    scope: "ACCOUNT",
    targetId: "",
    acceptsFlex: false,
    minDepositPercent: "",
    frequencies: ["WEEKLY", "BIWEEKLY", "MONTHLY"],
  });

  const loadPlans = (next = filters) => {
    const params = new URLSearchParams();
    if (next.status) params.set("status", next.status);
    if (next.clientId) params.set("clientId", next.clientId);
    if (next.agencyId) params.set("agencyId", next.agencyId);
    if (next.creatorId) params.set("creatorId", next.creatorId);
    if (next.from) params.set("from", next.from);
    if (next.to) params.set("to", next.to);
    if (next.overdue) params.set("overdue", "1");
    fetch(`/api/admin/flex/plans?${params.toString()}`)
      .then((response) => response.json())
      .then((body) => {
        if (body.error) throw new Error(body.error);
        setPlans(body.plans);
      })
      .catch((error) => toast.error(error.message));
  };

  useEffect(() => {
    fetch("/api/admin/flex/policy")
      .then((response) => response.json())
      .then((body) => setPolicy(body.policy || null))
      .catch(() => toast.error("Could not load Flex policy"));
    loadPlans();
  }, []);

  const openPlan = (planId) => {
    fetch(`/api/admin/flex/plans/${planId}`)
      .then((response) => response.json())
      .then((body) => {
        if (body.error) throw new Error(body.error);
        setSelected(body);
      })
      .catch((error) => toast.error(error.message));
  };

  return (
    <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
      <div className="mx-auto max-w-7xl space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-950">Admin</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Payollar Flex</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Deposit rules apply to new quotes. A plan that already exists keeps the terms it was accepted with.
          </p>
        </div>

        <PolicyForm policy={policy} onSaved={setPolicy} />

        <section className={cn(card, "px-5 py-5")}>
          <h2 className="text-sm font-semibold text-slate-950">Plans</h2>
          <form
            className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6"
            onSubmit={(event) => {
              event.preventDefault();
              loadPlans();
            }}
          >
            <select className="h-10 rounded-xl border border-slate-200 px-3 text-sm" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
              <option value="">Any status</option>
              {["PENDING_DEPOSIT", "ACTIVE", "PARTIALLY_PAID", "OVERDUE", "SUSPENDED", "COMPLETED", "CANCELLED"].map((status) => (
                <option key={status} value={status}>{status.toLowerCase().replaceAll("_", " ")}</option>
              ))}
            </select>
            <input className="h-10 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Client id" value={filters.clientId} onChange={(event) => setFilters({ ...filters, clientId: event.target.value })} />
            <input className="h-10 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Agency id" value={filters.agencyId} onChange={(event) => setFilters({ ...filters, agencyId: event.target.value })} />
            <input className="h-10 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Creator id" value={filters.creatorId} onChange={(event) => setFilters({ ...filters, creatorId: event.target.value })} />
            <input type="date" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
            <input type="date" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={filters.overdue} onChange={(event) => setFilters({ ...filters, overdue: event.target.checked })} />
              Overdue installments
            </label>
            <Button type="submit" className="rounded-full bg-slate-950">Apply</Button>
          </form>
          {!plans ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading plans</div>
          ) : plans.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No plans match these filters.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {plans.map((plan) => (
                <li key={plan.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm" onClick={() => openPlan(plan.id)}>
                    <span>
                      <span className="block font-medium text-slate-950">{plan.title}</span>
                      <span className="text-xs text-slate-500">{plan.client?.name || plan.client?.email} · {plan.status.toLowerCase().replaceAll("_", " ")}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block text-slate-950">{cedis(plan.outstandingGhs)} left</span>
                      <span className="text-xs text-slate-400">{cedis(plan.paidGhs)} paid</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {selected ? (
          <section className={cn(card, "px-5 py-5")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">{selected.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selected.client?.email} · fees locked at admin {selected.adminFeeBps / 100}% · platform {selected.platformFeeBps / 100}%
                </p>
              </div>
              <p className="text-sm tabular-nums text-slate-700">{cedis(selected.paidGhs)} paid · {cedis(selected.outstandingGhs)} left</p>
            </div>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Ledger</h3>
            {selected.ledger.length === 0 ? <p className="mt-2 text-sm text-slate-500">No ledger entries.</p> : (
              <ul className="mt-2 divide-y divide-slate-100">
                {selected.ledger.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3 py-2 text-sm">
                    <span>
                      <span className="block text-slate-900">{entry.type.toLowerCase().replaceAll("_", " ")}</span>
                      <span className="text-xs text-slate-500">{entry.memo || "—"}</span>
                    </span>
                    <span className="tabular-nums">{cedis(entry.amountGhs)}</span>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="mt-4 grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_auto]"
              onSubmit={async (event) => {
                event.preventDefault();
                const response = await fetch(`/api/admin/flex/plans/${selected.id}/reversal`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(reversal),
                });
                const body = await response.json();
                if (!response.ok) {
                  toast.error(body.error || "Could not reverse");
                  return;
                }
                toast.success("Reversal recorded");
                setReversal({ amountGhs: "", memo: "" });
                openPlan(selected.id);
                loadPlans();
              }}
            >
              <input className="h-10 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Amount GH₵" value={reversal.amountGhs} onChange={(event) => setReversal({ ...reversal, amountGhs: event.target.value })} />
              <input className="h-10 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Reason" value={reversal.memo} onChange={(event) => setReversal({ ...reversal, memo: event.target.value })} />
              <Button type="submit" variant="outline" className="rounded-full">Reverse</Button>
            </form>
          </section>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className={cn(card, "space-y-3 px-5 py-5")}
            onSubmit={async (event) => {
              event.preventDefault();
              const response = await fetch("/api/admin/flex/overrides", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ kind: "client", ...clientHold, category: clientHold.category || null }),
              });
              const body = await response.json();
              if (!response.ok) return toast.error(body.error || "Could not save");
              toast.success("Client restriction saved");
            }}
          >
            <h2 className="text-sm font-semibold text-slate-950">Client restriction</h2>
            <p className="text-sm text-slate-500">Blocks new Flex quotes, or sets the category used for the next deposit.</p>
            <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Client email" value={clientHold.email} onChange={(event) => setClientHold({ ...clientHold, email: event.target.value })} />
            <select className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" value={clientHold.category} onChange={(event) => setClientHold({ ...clientHold, category: event.target.value })}>
              <option value="">Automatic category</option>
              {["NEW", "VERIFIED", "TRUSTED", "PREMIUM", "ENTERPRISE"].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={clientHold.flexBlocked} onChange={(event) => setClientHold({ ...clientHold, flexBlocked: event.target.checked })} />
              Full pay only
            </label>
            <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Note" value={clientHold.note} onChange={(event) => setClientHold({ ...clientHold, note: event.target.value })} />
            <Button type="submit" className="rounded-full bg-slate-950">Save restriction</Button>
          </form>

          <form
            className={cn(card, "space-y-3 px-5 py-5")}
            onSubmit={async (event) => {
              event.preventDefault();
              const response = await fetch("/api/admin/flex/overrides", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  kind: "partner",
                  ...partner,
                  minDepositPercent: partner.minDepositPercent === "" ? null : Number(partner.minDepositPercent),
                }),
              });
              const body = await response.json();
              if (!response.ok) return toast.error(body.error || "Could not save");
              toast.success("Partner override saved");
            }}
          >
            <h2 className="text-sm font-semibold text-slate-950">Partner override</h2>
            <p className="text-sm text-slate-500">Turns Flex on or off for an agency, creator, listing, package, or rate card.</p>
            <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Agency id" value={partner.agencyId} onChange={(event) => setPartner({ ...partner, agencyId: event.target.value })} />
            <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Creator id" value={partner.creatorId} onChange={(event) => setPartner({ ...partner, creatorId: event.target.value })} />
            <select className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" value={partner.scope} onChange={(event) => setPartner({ ...partner, scope: event.target.value })}>
              <option value="ACCOUNT">Account</option>
              <option value="LISTING">Listing</option>
              <option value="PACKAGE">Package</option>
              <option value="RATE_CARD">Rate card</option>
            </select>
            {partner.scope !== "ACCOUNT" ? (
              <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Target id" value={partner.targetId} onChange={(event) => setPartner({ ...partner, targetId: event.target.value })} />
            ) : null}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={partner.acceptsFlex} onChange={(event) => setPartner({ ...partner, acceptsFlex: event.target.checked })} />
              Accept Flex
            </label>
            <input className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" placeholder="Minimum deposit %" value={partner.minDepositPercent} onChange={(event) => setPartner({ ...partner, minDepositPercent: event.target.value })} />
            <Button type="submit" className="rounded-full bg-slate-950">Save override</Button>
          </form>
        </div>
      </div>
    </div>
  );
}

function PolicyForm({ policy, onSaved }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (policy) setForm(policy);
  }, [policy]);

  if (!form) {
    return <div className={cn(card, "flex items-center gap-2 px-5 py-8 text-sm text-slate-500")}><Loader2 className="h-4 w-4 animate-spin" /> Loading policy</div>;
  }

  const set = (field, value) => setForm({ ...form, [field]: value });

  return (
    <form
      className={cn(card, "space-y-4 px-5 py-5")}
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
          const response = await fetch("/api/admin/flex/policy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
          const body = await response.json();
          if (!response.ok) {
            toast.error(body.error || "Could not save");
            return;
          }
          onSaved(body.policy);
          toast.success("Policy saved for new quotes");
        } finally {
          setSaving(false);
        }
      }}
    >
      <h2 className="text-sm font-semibold text-slate-950">Deposit rules</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Percent label="New client %" field="newClientDepositPercent" form={form} set={set} />
        <Percent label="Verified %" field="verifiedClientDepositPercent" form={form} set={set} />
        <Percent label="Trusted %" field="trustedClientDepositPercent" form={form} set={set} />
        <Percent label="Premium %" field="premiumClientDepositPercent" form={form} set={set} />
        <Percent label="Enterprise % (blank = full pay)" field="enterpriseClientDepositPercent" form={form} set={set} />
        <Percent label="Admin fee % (max 10)" field="adminFeePercent" form={form} set={set} />
        <label className="text-sm text-slate-600">
          Maximum days
          <input className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" value={form.maxDurationDays} onChange={(event) => set("maxDurationDays", Number(event.target.value))} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(form.media || {}).map(([type, row]) => (
          <div key={type} className="grid grid-cols-[1fr_120px] gap-2">
            <label className="text-sm text-slate-600">
              {type.replaceAll("_", " ").toLowerCase()} deposit %
              <input
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3"
                value={row.depositPercent}
                onChange={(event) => set("media", { ...form.media, [type]: { ...row, depositPercent: event.target.value } })}
              />
            </label>
            <label className="text-sm text-slate-600">
              Frequency
              <select
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-2 text-sm"
                value={row.frequency}
                onChange={(event) => set("media", { ...form.media, [type]: { ...row, frequency: event.target.value } })}
              >
                {["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}
              </select>
            </label>
          </div>
        ))}
      </div>
      <Button type="submit" className="rounded-full bg-slate-950" disabled={saving}>{saving ? "Saving…" : "Save policy"}</Button>
    </form>
  );
}

function Percent({ label, field, form, set }) {
  return (
    <label className="text-sm text-slate-600">
      {label}
      <input className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" value={form[field]} onChange={(event) => set(field, event.target.value)} />
    </label>
  );
}
