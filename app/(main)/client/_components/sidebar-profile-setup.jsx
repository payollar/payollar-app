"use client";

import { useState } from "react";
import Link from "next/link";
import { BorderBeam } from "border-beam";
import { MetalFx } from "metal-fx";
import { Check, ListChecks } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Compact sidebar promo for the client profile checklist. Same pattern as the creator's
 * "Get started" card: a short summary, then a dialog with each step linking to where it's done.
 */
export function SidebarProfileSetup({ setup }) {
  const [open, setOpen] = useState(false);
  const { setOpenMobile } = useSidebar();

  if (!setup || setup.complete) return null;

  const onNavigate = () => {
    setOpen(false);
    setOpenMobile(false);
  };

  return (
    <>
      <BorderBeam
        size="sm"
        theme="dark"
        colorVariant="ocean"
        strength={0.75}
        borderRadius={14}
        duration={7}
        className="w-full"
      >
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#0a1630] via-[#071022] to-[#05080f] px-3 py-2.5">
          <div className="relative flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0055ff]/20 text-[#8eb7ff]">
              <ListChecks className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-xs font-semibold text-white">Set up your profile</p>
                <p className="shrink-0 text-[10px] font-semibold tabular-nums text-[#8eb7ff]">
                  {setup.done}/{setup.total}
                </p>
              </div>
              <p className="mt-0.5 truncate text-[11px] leading-snug text-white/65">Takes about a minute</p>
            </div>
          </div>
          <div className="relative mt-2">
            <MetalFx variant="button" preset="chromatic" theme="dark" strength={0.85}>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-full bg-[#0055ff] px-3 text-[11px] font-semibold text-white transition hover:bg-[#0046d4]"
              >
                Finish setup
              </button>
            </MetalFx>
          </div>
        </div>
      </BorderBeam>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mx-2 max-w-sm gap-0 overflow-hidden rounded-3xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl sm:mx-auto">
          <DialogHeader className="gap-0.5 border-b border-slate-100 px-6 pb-4 pt-5 pr-14 text-left">
            <DialogTitle className="text-[17px] font-semibold leading-tight text-slate-950">Set up your profile</DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Nothing here is required. Brands take sponsors more seriously with a complete profile.
            </DialogDescription>
          </DialogHeader>

          <ul className="max-h-[55vh] space-y-0.5 overflow-y-auto px-3 py-3">
            {setup.steps.map((step) => (
              <li key={step.id}>
                <Link href={step.href} onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-100">
                  {step.done ? (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0055ff] text-white">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  ) : (
                    <span className="h-6 w-6 shrink-0 rounded-full border border-dashed border-slate-300" />
                  )}
                  <span className={cn("text-[15px]", step.done ? "text-slate-400 line-through" : "font-medium text-slate-950")}>
                    {step.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-4 border-t border-slate-100 px-6 py-4">
            <span className="shrink-0 text-sm font-semibold text-[#0055ff]">
              {setup.done} of {setup.total} done
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e6ecfb]">
              <div className="h-full rounded-full bg-[#0055ff] transition-all" style={{ width: `${setup.percent}%` }} />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
