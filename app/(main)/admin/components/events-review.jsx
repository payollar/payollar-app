"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { Building2, ExternalLink, Loader2, Search } from "lucide-react";
import { reviewEvent } from "@/actions/events";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EVENT_STATUS_META, eventPath, formatGhs } from "@/lib/events";
import { cn } from "@/lib/utils";

const ROLE_LABELS = { CLIENT: "Client", CREATOR: "Creator", MEDIA_AGENCY: "Media agency", ADMIN: "Admin" };
const FILTERS = [
  { id: "ALL", label: "All" },
  { id: "PENDING_REVIEW", label: "Pending review" },
  { id: "PUBLISHED", label: "Live" },
  { id: "REJECTED", label: "Rejected" },
];

function StatusPill({ status }) {
  const meta = EVENT_STATUS_META[status] || EVENT_STATUS_META.DRAFT;
  return <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.className)}>{meta.label}</span>;
}

function RejectDialog({ event, open, onOpenChange, onConfirm, busy }) {
  const [reason, setReason] = useState("");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md rounded-[22px] bg-white p-0">
        <DialogHeader className="border-b border-slate-100 px-6 py-5 text-left">
          <DialogTitle>Reject event</DialogTitle>
          <DialogDescription>
            Tell the organizer what to fix before resubmitting {event?.title}.
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 py-5">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="e.g. Add the venue and a clear description of the audience"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5"
          />
        </div>
        <DialogFooter className="border-t border-slate-100 px-6 py-4">
          <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy || !reason.trim()}
            onClick={() => onConfirm(reason.trim())}
            className="rounded-full bg-rose-600 text-white hover:bg-rose-700"
          >
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Reject event
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EventsReview({ events = [] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("PENDING_REVIEW");
  const [rejecting, setRejecting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((event) => {
      if (filter !== "ALL" && event.status !== filter) return false;
      if (!q) return true;
      return [event.title, event.city, event.organizer?.displayName, event.organizer?.email]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [events, query, filter]);

  const decide = (event, decision, reason = "") => {
    setBusyId(event.id);
    startTransition(async () => {
      try {
        await reviewEvent(event.id, decision, reason);
        toast.success(decision === "APPROVE" ? "Event approved and live" : "Event rejected");
        setRejecting(null);
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Could not update the event");
      } finally {
        setBusyId(null);
      }
    });
  };

  return (
    <section className="mt-5 overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Event review</h2>
          <p className="mt-0.5 text-sm text-slate-500">Approve events before sponsors can see them.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search event or organizer" className="h-10 rounded-full pl-9 text-sm sm:w-64" />
          </div>
          <div className="flex gap-1 overflow-x-auto rounded-full border border-slate-200 p-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={cn(
                  "h-8 shrink-0 rounded-full px-3 text-xs font-semibold",
                  filter === item.id ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-950">No events here</p>
          <p className="mt-1 text-sm text-slate-500">New event submissions will appear in this queue.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3">Event</th>
                <th className="px-4 py-3">Organizer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Cash raised</th>
                <th className="px-4 py-3">In-kind (est.)</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((event) => {
                const busy = isPending && busyId === event.id;
                return (
                  <tr key={event.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80">
                    <td className="max-w-[260px] px-5 py-3.5">
                      <p className="truncate text-sm font-semibold text-slate-950">{event.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {event.category} · {event.city} · {format(new Date(event.startsAt), "MMM d, yyyy")}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {event.packageCount} {event.packageCount === 1 ? "package" : "packages"} · {event.proposalCount} proposals
                      </p>
                    </td>
                    <td className="max-w-[240px] px-4 py-3.5">
                      <p className="truncate text-sm font-semibold text-slate-950">{event.organizer?.displayName || "—"}</p>
                      <p className="flex items-center gap-1 text-xs text-slate-500">
                        <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                        {ROLE_LABELS[event.organizer?.role] || event.organizer?.role}
                      </p>
                      <p className="truncate text-xs text-slate-400">{event.organizer?.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill status={event.status} />
                      {event.status === "REJECTED" && event.rejectionReason ? (
                        <p className="mt-1 max-w-[180px] truncate text-[11px] text-rose-600" title={event.rejectionReason}>
                          {event.rejectionReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm tabular-nums text-slate-900">{formatGhs(event.cashRaised)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm tabular-nums text-slate-600">{formatGhs(event.inKindCommitted)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">{format(new Date(event.createdAt), "MMM d, yyyy")}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {event.status === "PENDING_REVIEW" ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => decide(event, "APPROVE")}
                              className="h-8 rounded-full bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setRejecting(event)}
                              className="h-8 rounded-full px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </>
                        ) : null}
                        {event.status === "PUBLISHED" ? (
                          <Link href={eventPath(event.slug)} target="_blank" className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                            View <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <RejectDialog
        event={rejecting}
        open={Boolean(rejecting)}
        onOpenChange={(open) => !open && setRejecting(null)}
        busy={isPending}
        onConfirm={(reason) => decide(rejecting, "REJECT", reason)}
      />
    </section>
  );
}
