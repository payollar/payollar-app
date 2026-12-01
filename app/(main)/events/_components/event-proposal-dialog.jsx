"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { createEventProposal } from "@/actions/events";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatGhs } from "@/lib/events";

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5";
const labelClass = "mb-1.5 block text-xs font-semibold text-slate-700";

function initialValues(pkg) {
  return {
    cashAmount: pkg?.cashAmount ?? "",
    inKindValue: pkg?.inKindValue ?? "",
    inKindDescription: pkg?.inKindDescription ?? "",
    message: "",
  };
}

/**
 * Sends a proposal on a package (prefilled) or a fully custom one.
 * Cash and in-kind are entered and shown separately.
 */
export function EventProposalDialog({ open, onOpenChange, eventId, eventTitle, pkg }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState(() => initialValues(pkg));

  useEffect(() => {
    if (open) setValues(initialValues(pkg));
  }, [open, pkg]);

  const set = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }));

  const submit = (event) => {
    event.preventDefault();
    const data = new FormData();
    data.append("eventId", eventId);
    if (pkg?.id) data.append("packageId", pkg.id);
    Object.entries(values).forEach(([key, value]) => data.append(key, value));

    startTransition(async () => {
      try {
        await createEventProposal(data);
        toast.success("Proposal sent. The organizer will review it.");
        onOpenChange(false);
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Could not send the proposal");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-[22px] border-slate-200 bg-white p-0">
        <form onSubmit={submit}>
          <DialogHeader className="border-b border-slate-100 px-6 py-5 text-left">
            <DialogTitle className="text-lg font-semibold text-slate-950">
              {pkg ? `Propose for ${pkg.name}` : "Send a custom proposal"}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              {eventTitle}. Offer cash, an in-kind contribution, or both.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Cash (GH₵)</label>
                <input className={inputClass} type="number" min={0} step="0.01" value={values.cashAmount} onChange={set("cashAmount")} placeholder="0" />
                <p className="mt-1 text-[11px] text-slate-400">Monetary contribution</p>
              </div>
              <div>
                <label className={labelClass}>In-kind value (GH₵)</label>
                <input className={inputClass} type="number" min={0} step="0.01" value={values.inKindValue} onChange={set("inKindValue")} placeholder="0" />
                <p className="mt-1 text-[11px] text-slate-400">Estimated, not cash</p>
              </div>
            </div>

            <div>
              <label className={labelClass}>In-kind contribution</label>
              <input className={inputClass} value={values.inKindDescription} onChange={set("inKindDescription")} placeholder="Products, airtime, media, services or talent" maxLength={1000} />
            </div>

            <div>
              <label className={labelClass}>Message to the organizer (optional)</label>
              <textarea
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-950/5"
                rows={3}
                value={values.message}
                onChange={set("message")}
                maxLength={1000}
                placeholder="Who you are and what you'd bring to the event"
              />
            </div>

            {pkg ? (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Package asks for {formatGhs(pkg.cashAmount)} cash and {formatGhs(pkg.inKindValue)} in-kind (est.). You can change these before sending.
              </p>
            ) : null}
          </div>

          <DialogFooter className="border-t border-slate-100 px-6 py-4">
            <Button type="button" variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="rounded-full bg-slate-950 text-white hover:bg-slate-800">
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Send proposal
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
