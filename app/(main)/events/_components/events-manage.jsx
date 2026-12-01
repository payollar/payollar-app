"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowRight, BellRing, CalendarDays, Clock, PencilLine, Plus, Trash2 } from "lucide-react";
import { deleteEvent, respondToEventProposal } from "@/actions/events";
import {
  EVENT_STATUS_META,
  OPEN_PROPOSAL_STATUSES,
  PARTNERSHIP_STATUS_META,
  PROPOSAL_STATUS_META,
  eventPath,
  formatGhs,
} from "@/lib/events";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "events", label: "My events" },
  { id: "received", label: "Proposals received" },
  { id: "sent", label: "My proposals" },
  { id: "orders", label: "Orders" },
];

const cardClass = "rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]";
const ROLE_LABELS = { CLIENT: "Brand", CREATOR: "Creator", MEDIA_AGENCY: "Media house" };

function Pill({ meta }) {
  if (!meta) return null;
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>
      {meta.label}
    </span>
  );
}

function MoneyTile({ label, value, hint, emphasis = false }) {
  return (
    <div className={cn("rounded-[18px] border border-slate-200 bg-white p-4", emphasis && "border-slate-950")}>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tabular-nums text-slate-950">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

function ProposalMoney({ cash, inKind }) {
  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      <div className="rounded-xl bg-slate-50 px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cash</p>
        <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{formatGhs(cash)}</p>
      </div>
      <div className="rounded-xl bg-slate-50 px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">In-kind (est.)</p>
        <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{formatGhs(inKind)}</p>
      </div>
    </div>
  );
}

function EmptyState({ title, body }) {
  return (
    <div className="rounded-[22px] border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <p className="text-sm font-semibold text-slate-950">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{body}</p>
    </div>
  );
}

/** A proposal in the organizer's or sponsor's list. Negotiation itself happens on the thread page. */
function ProposalCard({ proposal, href, title, subtitle, isMyTurn, turnText, busy, onAccept, onClose, closeLabel }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={href} className="truncate text-sm font-semibold text-slate-950 hover:underline">
            {title}
          </Link>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        <Pill meta={PROPOSAL_STATUS_META[proposal.status]} />
      </div>

      <div className="mt-3">
        <ProposalMoney cash={proposal.cashAmount} inKind={proposal.inKindValue} />
        {proposal.inKindDescription ? <p className="mt-2 line-clamp-2 text-xs text-slate-600">In-kind: {proposal.inKindDescription}</p> : null}
      </div>

      <p className={cn("mt-3 text-xs", isMyTurn ? "font-semibold text-emerald-700" : "text-slate-500")}>{turnText}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={href} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50">
          Open negotiation
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {isMyTurn && onAccept ? (
          <button type="button" disabled={busy} onClick={onAccept} className="h-9 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
            Accept terms
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`${closeLabel} this proposal?`)) onClose();
          }}
          className="h-9 rounded-full px-4 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
        >
          {closeLabel}
        </button>
      </div>
    </article>
  );
}

function OrderRow({ order, basePath }) {
  return (
    <li className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_120px_130px] md:items-center md:gap-4">
      <div className="min-w-0">
        <Link href={`${basePath}/orders/${order.id}`} className="truncate text-sm font-semibold text-slate-950 hover:underline">
          {order.event.title}
        </Link>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {order.side === "ORGANIZER" ? "Sponsor" : "Organizer"}: {order.counterpart?.name} · {format(new Date(order.event.startsAt), "MMM d, yyyy")}
        </p>
        <div className="mt-2">
          <Pill meta={PARTNERSHIP_STATUS_META[order.status]} />
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${order.progress.percent}%` }} />
          </div>
          <span className="w-9 text-right text-xs tabular-nums text-slate-500">{order.progress.percent}%</span>
        </div>
        <p className={cn("mt-1.5 truncate text-xs", order.nextAction ? "font-semibold text-slate-800" : "text-slate-400")}>
          {order.nextAction || (order.status === "COMPLETED" ? "Completed" : "Waiting on the other side")}
        </p>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cash</p>
        <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{formatGhs(order.cashAmount)}</p>
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">In-kind (est.)</p>
        <p className="mt-0.5 text-sm tabular-nums text-slate-600">{formatGhs(order.inKindValue)}</p>
      </div>
    </li>
  );
}

function OrderList({ title, orders, basePath, emptyBody }) {
  return (
    <section>
      <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      {orders.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-500">{emptyBody}</div>
      ) : (
        <div className="overflow-hidden rounded-[22px] border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {orders.map((order) => (
              <OrderRow key={order.id} order={order} basePath={basePath} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function EventsManage({ workspace, viewer, basePath = "/client/events" }) {
  const router = useRouter();
  const [tab, setTab] = useState("events");
  const [busyId, setBusyId] = useState(null);
  const [isPending, startTransition] = useTransition();

  const { totals, organizedEvents, receivedProposals, sentProposals, partnerships, organizerOrders } = workspace;

  const respond = (proposalId, action, formData = null) => {
    setBusyId(proposalId);
    startTransition(async () => {
      try {
        const result = await respondToEventProposal(proposalId, action, formData);
        if (action === "ACCEPT" && result?.partnershipId) {
          toast.success("Partnership agreed. Track it in the order.");
          router.push(`${basePath}/orders/${result.partnershipId}`);
          return;
        }
        const messages = { MESSAGE: "Message sent", OFFER: "New terms sent", DECLINE: "Proposal updated" };
        toast.success(messages[action] || "Updated");
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Something went wrong");
      } finally {
        setBusyId(null);
      }
    });
  };

  const removeEvent = (event) => {
    if (!window.confirm(`Delete "${event.title}"? This can't be undone.`)) return;
    setBusyId(event.id);
    startTransition(async () => {
      try {
        await deleteEvent(event.id);
        toast.success("Event deleted");
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Could not delete the event");
      } finally {
        setBusyId(null);
      }
    });
  };

  // Organizer's turn: the sponsor made the latest offer. Sponsor's turn: the organizer did.
  const awaitingMyResponse = receivedProposals.filter((p) => p.lastOfferBy === "PARTNER").length;
  const sentOpen = sentProposals.filter((p) => OPEN_PROPOSAL_STATUSES.includes(p.status));
  const waitingOnMe = sentOpen.filter((p) => p.lastOfferBy === "ORGANIZER").length;
  const ordersNeedingAction = [...organizerOrders, ...partnerships].filter((order) => order.nextAction).length;

  const busy = isPending;
  const counts = {
    events: organizedEvents.length,
    received: receivedProposals.length,
    sent: sentOpen.length,
    orders: organizerOrders.length + partnerships.length,
  };
  const needsAttention = { received: awaitingMyResponse, sent: waitingOnMe, orders: ordersNeedingAction };

  const banners = [
    awaitingMyResponse > 0
      ? {
          key: "received",
          tone: "amber",
          text: (
            <>
              <span className="font-semibold">
                {awaitingMyResponse} {awaitingMyResponse === 1 ? "proposal is" : "proposals are"} waiting for your response.
              </span>{" "}
              Sponsors are more likely to stay when you reply quickly.
            </>
          ),
          action: "Review now",
          tab: "received",
        }
      : null,
    waitingOnMe > 0
      ? {
          key: "sent",
          tone: "sky",
          text: (
            <>
              <span className="font-semibold">
                {waitingOnMe === 1 ? "An organizer sent" : "Organizers sent"} you new terms.
              </span>{" "}
              Accept them or counter to confirm the partnership.
            </>
          ),
          action: "View offers",
          tab: "sent",
        }
      : null,
    ordersNeedingAction > 0
      ? {
          key: "orders",
          tone: "emerald",
          text: (
            <>
              <span className="font-semibold">
                {ordersNeedingAction} {ordersNeedingAction === 1 ? "order needs" : "orders need"} your action.
              </span>{" "}
              Payments, deliverables and reports are tracked on each order.
            </>
          ),
          action: "Open orders",
          tab: "orders",
        }
      : null,
  ].filter(Boolean);

  const toneClasses = {
    amber: { box: "border-amber-200 bg-amber-50 text-amber-950", icon: "bg-amber-100 text-amber-700", button: "bg-amber-950 hover:bg-amber-900" },
    sky: { box: "border-sky-200 bg-sky-50 text-sky-950", icon: "bg-sky-100 text-sky-700", button: "bg-sky-950 hover:bg-sky-900" },
    emerald: { box: "border-emerald-200 bg-emerald-50 text-emerald-950", icon: "bg-emerald-100 text-emerald-700", button: "bg-emerald-950 hover:bg-emerald-900" },
  };

  return (
    <div className="mx-auto max-w-6xl pb-16">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Events</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">My events & proposals</h1>
        </div>
        <div className="flex gap-2">
          <Link href={basePath} className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Browse events
          </Link>
          <Link href={`${basePath}/new`} className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800">
            <Plus className="h-4 w-4" />
            Host an event
          </Link>
        </div>
      </div>

      {banners.length ? (
        <div className="mt-6 space-y-3">
          {banners.map((banner) => (
            <div
              key={banner.key}
              className={cn("flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between", toneClasses[banner.tone].box)}
            >
              <div className="flex items-center gap-3">
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", toneClasses[banner.tone].icon)}>
                  <BellRing className="h-4 w-4" />
                </span>
                <p className="text-sm">{banner.text}</p>
              </div>
              <button
                type="button"
                onClick={() => setTab(banner.tab)}
                className={cn("inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-white", toneClasses[banner.tone].button)}
              >
                {banner.action}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* Money summary: cash and in-kind are never added together. */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="text-sm font-semibold text-slate-950">As organizer</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <MoneyTile label="Cash target" value={formatGhs(totals.organizer.cashTarget)} />
            <MoneyTile label="Cash raised" value={formatGhs(totals.organizer.cashRaised)} emphasis />
            <MoneyTile label="In-kind committed" value={formatGhs(totals.organizer.inKindCommitted)} hint="Estimated value, not cash" />
          </div>
        </section>
        <section className={cardClass}>
          <h2 className="text-sm font-semibold text-slate-950">As sponsor or partner</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <MoneyTile label="Cash committed" value={formatGhs(totals.partner.cashCommitted)} emphasis />
            <MoneyTile label="In-kind contributed" value={formatGhs(totals.partner.inKindContributed)} hint="Estimated value, not cash" />
          </div>
        </section>
      </div>

      <div className="mt-6 flex gap-1.5 overflow-x-auto rounded-full border border-slate-200 bg-white p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition",
              tab === item.id ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            {item.label}
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px]",
                tab === item.id
                  ? "bg-white/20"
                  : needsAttention[item.id] > 0
                    ? "bg-amber-100 font-semibold text-amber-700"
                    : "bg-slate-100 text-slate-500"
              )}
            >
              {counts[item.id]}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "events" ? (
          organizedEvents.length === 0 ? (
            <EmptyState title="No events yet" body="Host an event to start receiving sponsorship and partnership proposals." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {organizedEvents.map((event) => (
                <article key={event.id} className={cardClass}>
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9]">
                      {event.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-950">{event.title}</p>
                        <Pill meta={EVENT_STATUS_META[event.status]} />
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                        {format(new Date(event.startsAt), "MMM d, yyyy")} · {event.city}
                      </p>
                    </div>
                  </div>

                  {event.status === "PENDING_REVIEW" ? (
                    <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Payollar is reviewing this event. You&apos;ll be notified when it goes live and sponsors can send proposals.
                    </p>
                  ) : null}

                  {event.status === "DRAFT" ? (
                    <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                      Only you can see this draft. Open Edit to finish it and submit it for review.
                    </p>
                  ) : null}

                  {event.status === "REJECTED" && event.rejectionReason ? (
                    <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">Needs changes: {event.rejectionReason}</p>
                  ) : null}

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cash raised</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                        {formatGhs(event.cashRaised)}
                        {event.fundingTarget ? <span className="font-normal text-slate-400"> / {formatGhs(event.fundingTarget)}</span> : null}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">In-kind (est.)</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{formatGhs(event.inKindCommitted)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {event.packages.length} {event.packages.length === 1 ? "package" : "packages"} · {event.partnerCount} partners
                    </span>
                    <span>{event.openProposalCount} open</span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {event.status !== "COMPLETED" && event.status !== "CANCELLED" ? (
                      <Link href={`${basePath}/${event.slug}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                        <PencilLine className="h-3.5 w-3.5" />
                        Edit
                      </Link>
                    ) : null}
                    {event.status === "PUBLISHED" ? (
                      <Link href={eventPath(event.slug)} className="inline-flex h-9 items-center rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                        View public page
                      </Link>
                    ) : null}
                    {event.partnerCount === 0 && event.openProposalCount === 0 ? (
                      <button
                        type="button"
                        disabled={busy && busyId === event.id}
                        onClick={() => removeEvent(event)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )
        ) : null}

        {tab === "received" ? (
          receivedProposals.length === 0 ? (
            <EmptyState title="No open proposals" body="When sponsors or partners propose on your events, they'll appear here." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {receivedProposals.map((proposal) => {
                const isMyTurn = proposal.lastOfferBy === "PARTNER";
                return (
                  <ProposalCard
                    key={proposal.id}
                    proposal={proposal}
                    href={`/messages/event/${proposal.id}`}
                    title={proposal.proposer.mediaAgency?.agencyName || proposal.proposer.name || "Payollar member"}
                    subtitle={`${ROLE_LABELS[proposal.proposer.role] || "Partner"} · ${proposal.event.title} · ${proposal.package?.name ? proposal.package.name : "Custom proposal"}`}
                    isMyTurn={isMyTurn}
                    turnText={isMyTurn ? "Your turn: review their terms." : "Waiting for the sponsor to respond to your offer."}
                    busy={busy && busyId === proposal.id}
                    onAccept={() => respond(proposal.id, "ACCEPT")}
                    onClose={() => respond(proposal.id, "DECLINE")}
                    closeLabel="Decline"
                  />
                );
              })}
            </div>
          )
        ) : null}

        {tab === "sent" ? (
          sentOpen.length === 0 ? (
            <EmptyState title="No proposals sent" body="Browse events and send a proposal on a package to start a partnership." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {sentOpen.map((proposal) => {
                const isMyTurn = proposal.lastOfferBy === "ORGANIZER";
                return (
                  <ProposalCard
                    key={proposal.id}
                    proposal={proposal}
                    href={`/messages/event/${proposal.id}`}
                    title={proposal.event.title}
                    subtitle={`${proposal.package?.name ? `Package: ${proposal.package.name}` : "Custom proposal"} · sent ${format(new Date(proposal.createdAt), "MMM d")}`}
                    isMyTurn={isMyTurn}
                    turnText={isMyTurn ? "Your turn: the organizer sent new terms." : "Waiting for the organizer to respond."}
                    busy={busy && busyId === proposal.id}
                    onAccept={() => respond(proposal.id, "ACCEPT")}
                    onClose={() => respond(proposal.id, "DECLINE")}
                    closeLabel="Withdraw"
                  />
                );
              })}
            </div>
          )
        ) : null}

        {tab === "orders" ? (
          <div className="space-y-6">
            <OrderList
              title="On my events"
              orders={organizerOrders}
              basePath={basePath}
              emptyBody="When a sponsor's proposal is accepted on one of your events, the order appears here."
            />
            <OrderList
              title="My partnerships"
              orders={partnerships}
              basePath={basePath}
              emptyBody="Accepted proposals on events you sponsor appear here."
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
