"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Loader2, Send, X } from "lucide-react";
import { getEventProposalThread, respondToEventProposal } from "@/actions/events";
import { PROPOSAL_STATUS_META, formatGhs } from "@/lib/events";
import { cn } from "@/lib/utils";

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";
const textareaClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";
const cardClass = "rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]";

const EMPTY_OFFER = { cash: "", inKind: "", inKindDescription: "", message: "" };

function Pill({ meta }) {
  if (!meta) return null;
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>
      {meta.label}
    </span>
  );
}

function MoneyRow({ cash, inKind, inKindDescription, compact = false }) {
  return (
    <div className={cn("grid grid-cols-2 gap-2", compact ? "text-xs" : "text-sm")}>
      <div className="rounded-xl bg-slate-50 px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cash</p>
        <p className="mt-0.5 font-semibold tabular-nums text-slate-950">{formatGhs(cash)}</p>
      </div>
      <div className="rounded-xl bg-slate-50 px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">In-kind (est.)</p>
        <p className="mt-0.5 font-semibold tabular-nums text-slate-950">{formatGhs(inKind)}</p>
      </div>
      {inKindDescription ? (
        <p className="col-span-2 whitespace-pre-line text-xs text-slate-600">In-kind: {inKindDescription}</p>
      ) : null}
    </div>
  );
}

const TYPE_LABEL = {
  OFFER: "Opening offer",
  COUNTER: "New offer",
  ACCEPT: "Accepted",
  DECLINE: "Closed",
};

export function EventProposalThread({ data: initialData, basePath, embedded = false, backHref, backLabel }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [liveData, setLiveData] = useState(initialData);

  // Keep the thread current: pick up the server copy after an action, and poll for new messages while open.
  useEffect(() => setLiveData(initialData), [initialData]);
  const data = liveData;
  const openNow = Boolean(data.open);
  const proposalId = data.proposal.id;
  useEffect(() => {
    if (!openNow) return undefined;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const next = await getEventProposalThread(proposalId);
        if (active && next) setLiveData(next);
      } catch {
        // Keep what is on screen.
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [openNow, proposalId]);
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState("");
  const [showOffer, setShowOffer] = useState(false);
  const [offer, setOffer] = useState(EMPTY_OFFER);

  const { proposal, messages, side, open, isMyTurn, counterpart, organizerName, partnerName, partnershipId } = data;
  const isOrganizer = side === "ORGANIZER";
  const otherName = counterpart?.name || "the other side";
  const lastOfferName = proposal.lastOfferBy === "ORGANIZER" ? organizerName : partnerName;
  const eventHref = `${basePath}/${proposal.event.slug}`;

  const run = (action, formData = null, onDone) => {
    setBusy(action);
    startTransition(async () => {
      try {
        const result = await respondToEventProposal(proposal.id, action, formData);
        const messagesByAction = {
          MESSAGE: "Message sent",
          OFFER: "New terms sent",
          ACCEPT: "Partnership agreed",
          DECLINE: isOrganizer ? "Proposal declined" : "Proposal withdrawn",
        };
        toast.success(messagesByAction[action] || "Updated");
        onDone?.();
        if (action === "ACCEPT" && result?.partnershipId) {
          router.push(`${basePath}/orders/${result.partnershipId}`);
          return;
        }
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Something went wrong");
      } finally {
        setBusy(null);
      }
    });
  };

  const sendNote = (event) => {
    event.preventDefault();
    const formData = new FormData();
    formData.append("body", note);
    run("MESSAGE", formData, () => setNote(""));
  };

  const sendOffer = (event) => {
    event.preventDefault();
    const formData = new FormData();
    formData.append("cashAmount", offer.cash);
    formData.append("inKindValue", offer.inKind);
    formData.append("inKindDescription", offer.inKindDescription);
    formData.append("message", offer.message);
    run("OFFER", formData, () => {
      setShowOffer(false);
      setOffer(EMPTY_OFFER);
    });
  };

  const pending = isPending;

  return (
    <div className={embedded ? "min-h-0 flex-1 overflow-y-auto rounded-[1.6rem] bg-white p-5 md:p-6" : "mx-auto max-w-6xl pb-16"}>
      <Link href={backHref || `${basePath}/manage`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" />
        {backLabel || "Back to events"}
      </Link>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Negotiation</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{proposal.event.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isOrganizer ? "Sponsor" : "Organizer"}: <span className="font-medium text-slate-700">{otherName}</span>
            {proposal.packageName ? <> · Package: {proposal.packageName}</> : <> · Custom proposal</>}
          </p>
        </div>
        <Pill meta={PROPOSAL_STATUS_META[proposal.status]} />
      </div>

      {!open ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-700">
            {proposal.status === "ACCEPTED"
              ? "This proposal was accepted and is now a partnership."
              : "This negotiation is closed. No more offers can be made."}
          </p>
          {partnershipId ? (
            <Link
              href={`${basePath}/orders/${partnershipId}`}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Open order
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      ) : isMyTurn ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-3.5 w-3.5" />
          </span>
          <p>
            <span className="font-semibold">It&apos;s your turn.</span> {lastOfferName} sent the latest terms. Accept them, send a counter-offer or leave a note.
          </p>
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Waiting for <span className="font-semibold text-slate-900">{otherName}</span> to respond to your offer. You can still leave a note.
        </div>
      )}

      <div className={cn("mt-6 grid gap-6 lg:items-start", embedded ? "xl:grid-cols-[minmax(0,1fr)_300px]" : "lg:grid-cols-[minmax(0,1fr)_340px]")}>
        {/* Thread */}
        <section className={cn(cardClass, "flex flex-col")}>
          <h2 className="text-sm font-semibold text-slate-950">Conversation</h2>

          <ul className="mt-4 space-y-3">
            {messages.length === 0 ? (
              <li className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No messages yet.</li>
            ) : null}
            {messages.map((message) => {
              const mine = message.senderSide === side;
              const who = message.senderSide === "ORGANIZER" ? organizerName : partnerName;
              const isOffer = message.type === "OFFER" || message.type === "COUNTER";
              const label = TYPE_LABEL[message.type];
              return (
                <li key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-4 py-3 text-sm",
                      mine ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-900",
                      isOffer && !mine && "bg-sky-50 text-sky-950"
                    )}
                  >
                    <p className={cn("text-[11px] font-semibold", mine ? "text-white/60" : "text-slate-500")}>
                      {mine ? "You" : who}
                      {label ? ` · ${label}` : ""} · {format(new Date(message.createdAt), "MMM d, p")}
                    </p>
                    {isOffer ? (
                      <div className="mt-2">
                        <MoneyRow
                          compact
                          cash={message.cashAmount}
                          inKind={message.inKindValue}
                          inKindDescription={message.inKindDescription}
                        />
                      </div>
                    ) : null}
                    {message.body ? <p className="mt-1.5 whitespace-pre-line leading-relaxed">{message.body}</p> : null}
                    {message.type === "ACCEPT" ? <p className="mt-1.5">Accepted these terms.</p> : null}
                    {message.type === "DECLINE" && !message.body ? <p className="mt-1.5">Closed the negotiation.</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {open ? (
            <form onSubmit={sendNote} className="mt-5 flex items-end gap-2 border-t border-slate-100 pt-4">
              <textarea
                className={cn(textareaClass, "min-h-[44px] flex-1 resize-none")}
                rows={1}
                maxLength={2000}
                placeholder="Write a note…"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
              <button
                type="submit"
                disabled={pending || !note.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                {busy === "MESSAGE" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send
              </button>
            </form>
          ) : null}
        </section>

        {/* Terms + decisions */}
        <aside className="space-y-5">
          <section className={cardClass}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current terms</p>
            <p className="mt-1 text-xs text-slate-500">Latest offer from {lastOfferName}</p>
            <div className="mt-3">
              <MoneyRow cash={proposal.cashAmount} inKind={proposal.inKindValue} inKindDescription={proposal.inKindDescription} />
            </div>
            <p className="mt-3 text-[11px] text-slate-400">Cash and in-kind value are tracked separately. In-kind is an estimate, not cash.</p>
          </section>

          {proposal.benefits?.length ? (
            <section className={cardClass}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Package benefits</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {proposal.benefits.map((benefit) => (
                  <li key={benefit} className="flex gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    {benefit}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {open ? (
            <section className={cardClass}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Decide</p>

              {isMyTurn ? (
                <div className="mt-3 space-y-2.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run("ACCEPT")}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {busy === "ACCEPT" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Accept these terms
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOffer((value) => !value)}
                    className="h-10 w-full rounded-full border border-slate-200 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {showOffer ? "Hide counter-offer" : "Send a counter-offer"}
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">You can accept or counter once {otherName} replies.</p>
              )}

              {showOffer && isMyTurn ? (
                <form onSubmit={sendOffer} className="mt-4 space-y-2.5 rounded-2xl bg-slate-50 p-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input className={inputClass} type="number" min={0} step="0.01" placeholder="Cash (GH₵)" value={offer.cash} onChange={(e) => setOffer({ ...offer, cash: e.target.value })} />
                    <input className={inputClass} type="number" min={0} step="0.01" placeholder="In-kind (est.)" value={offer.inKind} onChange={(e) => setOffer({ ...offer, inKind: e.target.value })} />
                  </div>
                  <textarea className={cn(textareaClass, "min-h-[64px]")} placeholder="In-kind details (optional)" value={offer.inKindDescription} onChange={(e) => setOffer({ ...offer, inKindDescription: e.target.value })} maxLength={1000} />
                  <input className={inputClass} placeholder="Message (optional)" value={offer.message} onChange={(e) => setOffer({ ...offer, message: e.target.value })} maxLength={1000} />
                  <button type="submit" disabled={pending} className="h-10 w-full rounded-full bg-slate-950 text-sm font-semibold text-white disabled:opacity-60">
                    {busy === "OFFER" ? "Sending…" : "Send counter-offer"}
                  </button>
                </form>
              ) : null}

              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(isOrganizer ? "Decline this proposal?" : "Withdraw this proposal?")) run("DECLINE");
                }}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" />
                {isOrganizer ? "Decline proposal" : "Withdraw proposal"}
              </button>
            </section>
          ) : null}

          <Link href={eventHref} className="block text-center text-xs font-semibold text-slate-500 hover:text-slate-900">
            View event page
          </Link>
        </aside>
      </div>
    </div>
  );
}
