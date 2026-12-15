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

const EMPTY_FORM = {
  scope: "ACCOUNT",
  targetId: "",
  acceptsFlex: false,
  minDepositPercent: "",
  minBookingGhs: "",
  maxDurationDays: "",
  upfrontPercent: "",
  frequencies: ["WEEKLY", "BIWEEKLY", "MONTHLY"],
  cancellationNote: "",
};

export function FlexPartnerDesk({ variant = "agency" }) {
  const [settings, setSettings] = useState(null);
  const [plans, setPlans] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = () => {
    Promise.all([
      fetch("/api/flex/partner/settings").then((response) => response.json().then((body) => ({ ok: response.ok, body }))),
      fetch("/api/flex/partner/plans").then((response) => response.json().then((body) => ({ ok: response.ok, body }))),
    ])
      .then(([settingsResult, plansResult]) => {
        if (!settingsResult.ok) throw new Error(settingsResult.body.error || "Could not load settings");
        setSettings(settingsResult.body);
        if (settingsResult.body.account) {
          setForm((current) => ({
            ...current,
            ...settingsResult.body.account,
            scope: "ACCOUNT",
            targetId: "",
            minDepositPercent: settingsResult.body.account.minDepositPercent ?? "",
            minBookingGhs: settingsResult.body.account.minBookingGhs ?? "",
            maxDurationDays: settingsResult.body.account.maxDurationDays ?? "",
            upfrontPercent: settingsResult.body.account.upfrontPercent ?? "",
          }));
        }
        if (!plansResult.ok) throw new Error(plansResult.body.error || "Could not load plans");
        setPlans(plansResult.body.plans || []);
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/flex/partner/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = await response.json();
      if (!response.ok) {
        toast.error(body.error || "Could not save");
        return;
      }
      toast.success(form.acceptsFlex ? "Payollar Flex is on for this setting" : "This setting requires pay in full");
      load();
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!settings && !error ? (
        <div className={cn(card, "flex items-center gap-2 px-5 py-8 text-sm text-slate-500")}>
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Flex
        </div>
      ) : null}
      {error ? <div className={cn(card, "px-5 py-8 text-sm text-slate-600")}>{error}</div> : null}
      {settings ? (
        <form onSubmit={save} className={cn(card, "space-y-4 px-5 py-5")}>
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Where Flex is accepted</h2>
            <p className="mt-1 text-sm text-slate-500">
              {variant === "agency"
                ? "The account setting applies first. A listing, package, or rate card can turn Flex off or raise the deposit."
                : "Clients can choose Flex on your work only after this account accepts it."}
            </p>
            {settings.enabled ? null : (
              <p className="mt-2 text-sm text-slate-600">Flex checkout is off for clients right now. Saved settings apply when it is turned on.</p>
            )}
          </div>
          {variant === "agency" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-600">
                Applies to
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3"
                  value={form.scope}
                  onChange={(event) => setForm({ ...form, scope: event.target.value, targetId: "" })}
                >
                  <option value="ACCOUNT">Whole account</option>
                  <option value="LISTING">One listing</option>
                  <option value="PACKAGE">One package</option>
                  <option value="RATE_CARD">One rate card</option>
                </select>
              </label>
              {form.scope !== "ACCOUNT" ? (
                <label className="text-sm text-slate-600">
                  {form.scope === "LISTING" ? "Listing" : form.scope === "PACKAGE" ? "Package" : "Rate card"}
                  <select
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3"
                    value={form.targetId}
                    onChange={(event) => setForm({ ...form, targetId: event.target.value })}
                  >
                    <option value="">Choose</option>
                    {(form.scope === "LISTING" ? settings.targets.listings : form.scope === "PACKAGE" ? settings.targets.packages : settings.targets.rateCards).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={form.acceptsFlex}
              onChange={(event) => setForm({ ...form, acceptsFlex: event.target.checked })}
            />
            Accept Payollar Flex
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Minimum deposit %" value={form.minDepositPercent} onChange={(value) => setForm({ ...form, minDepositPercent: value })} />
            <Field label="Minimum booking (GH₵)" value={form.minBookingGhs} onChange={(value) => setForm({ ...form, minBookingGhs: value })} />
            <Field label="Maximum days" value={form.maxDurationDays} onChange={(value) => setForm({ ...form, maxDurationDays: value })} />
            <Field label="Upfront share %" value={form.upfrontPercent} onChange={(value) => setForm({ ...form, upfrontPercent: value })} />
          </div>
          <fieldset>
            <legend className="text-sm text-slate-600">Frequencies</legend>
            <div className="mt-2 flex flex-wrap gap-3 text-sm">
              {["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"].map((frequency) => (
                <label key={frequency} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.frequencies.includes(frequency)}
                    onChange={(event) => {
                      const frequencies = event.target.checked
                        ? [...form.frequencies, frequency]
                        : form.frequencies.filter((item) => item !== frequency);
                      setForm({ ...form, frequencies });
                    }}
                  />
                  {frequency.toLowerCase()}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm text-slate-600">
            Note for clients
            <textarea
              value={form.cancellationNote}
              onChange={(event) => setForm({ ...form, cancellationNote: event.target.value })}
              className="mt-1 min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </label>
          <Button type="submit" className="rounded-full bg-slate-950" disabled={saving}>
            {saving ? "Saving…" : "Save Flex setting"}
          </Button>
          {settings.overrides?.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {settings.overrides.map((row) => (
                <li key={row.id} className="flex justify-between py-2">
                  <span className="text-slate-700">{row.scope.toLowerCase().replace("_", " ")}</span>
                  <span className="text-slate-500">{row.acceptsFlex ? "Flex on" : "Pay in full"}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      ) : null}

      <section className={cn(card, "px-5 py-5")}>
        <h2 className="text-sm font-semibold text-slate-950">Incoming plans</h2>
        {!plans ? null : plans.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No Flex plans include your bookings yet.</p>
        ) : (
          <div className="mt-3 space-y-4">
            {plans.map((plan) =>
              plan.bookings.map((booking) => (
                <IncomingBooking key={booking.id} plan={plan} booking={booking} onDone={load} />
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, value, onChange }) {
  return (
    <label className="text-sm text-slate-600">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3"
      />
    </label>
  );
}

function IncomingBooking({ plan, booking, onDone }) {
  const [deposit, setDeposit] = useState("50");
  const [frequency, setFrequency] = useState("WEEKLY");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const paused = booking.milestones.some((milestone) => milestone.pauseInstructed);
  const acked = paused && booking.milestones.filter((milestone) => milestone.pauseInstructed).every((milestone) => milestone.partnerPausedAck);

  const send = async (action) => {
    setBusy(action);
    try {
      const response = await fetch(`/api/flex/partner/plans/${plan.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id, action, depositPercent: Number(deposit), frequency, note }),
      });
      const body = await response.json();
      if (!response.ok) {
        toast.error(body.error || "Could not update this booking");
        return;
      }
      toast.success(action === "DECLINE" ? "Booking moved to pay in full" : "Updated");
      onDone();
    } catch {
      toast.error("Could not update this booking");
    } finally {
      setBusy("");
    }
  };

  return (
    <article className="rounded-xl border border-slate-100 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium text-slate-950">{booking.title}</p>
          <p className="mt-1 text-xs text-slate-500">
            Plan {plan.status.toLowerCase().replaceAll("_", " ")} · {booking.approval?.status?.toLowerCase() || "pending"}
          </p>
        </div>
        <p className="text-sm tabular-nums text-slate-700">{cedis(booking.agreedGhs)}</p>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-slate-400">Funded</dt>
          <dd className="tabular-nums text-slate-800">{cedis(booking.fundedGhs)}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Remainder</dt>
          <dd className="tabular-nums text-slate-800">{cedis(booking.remainderGhs)}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Delivery</dt>
          <dd className="text-slate-800">{plan.deliveryStatus.toLowerCase().replaceAll("_", " ")}</dd>
        </div>
      </dl>
      <ul className="mt-3 space-y-1">
        {booking.milestones.map((milestone) => (
          <li key={milestone.id} className="flex justify-between text-xs text-slate-500">
            <span>
              {milestone.label}
              {milestone.pauseInstructed ? " · pause requested" : ""}
              {milestone.partnerPausedAck ? " · confirmed" : ""}
            </span>
            <span className="tabular-nums">{cedis(milestone.fundedGhs)} / {cedis(milestone.amountGhs)}</span>
          </li>
        ))}
      </ul>
      {booking.fullPayRequired ? (
        <p className="mt-3 text-sm text-slate-600">This booking is off Flex. The client pays the remainder in full.</p>
      ) : booking.approval?.status === "ACCEPTED" ? (
        <p className="mt-3 text-sm text-slate-600">Terms accepted.</p>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-500">The client can pay after you accept.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="rounded-full bg-slate-950" disabled={Boolean(busy)} onClick={() => send("ACCEPT")}>
              {busy === "ACCEPT" ? "Saving…" : "Accept"}
            </Button>
            <Button type="button" variant="outline" className="rounded-full" disabled={Boolean(busy)} onClick={() => send("DECLINE")}>
              {busy === "DECLINE" ? "Saving…" : "Decline"}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[100px_140px_minmax(0,1fr)_auto]">
            <input value={deposit} onChange={(event) => setDeposit(event.target.value)} className="h-10 rounded-xl border border-slate-200 px-3 text-sm" aria-label="Counter deposit percent" />
            <select value={frequency} onChange={(event) => setFrequency(event.target.value)} className="h-10 rounded-xl border border-slate-200 px-3 text-sm">
              <option value="WEEKLY">Weekly</option>
              <option value="BIWEEKLY">Biweekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="MILESTONE">Milestone</option>
            </select>
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
            <Button type="button" variant="outline" className="rounded-full" disabled={Boolean(busy)} onClick={() => send("NEGOTIATE")}>
              {busy === "NEGOTIATE" ? "Sending…" : "Send counter"}
            </Button>
          </div>
        </div>
      )}
      {paused && !acked ? (
        <Button type="button" variant="outline" className="mt-3 rounded-full" disabled={Boolean(busy)} onClick={() => send("ACK_PAUSE")}>
          {busy === "ACK_PAUSE" ? "Saving…" : "Confirm delivery is paused"}
        </Button>
      ) : null}
    </article>
  );
}
