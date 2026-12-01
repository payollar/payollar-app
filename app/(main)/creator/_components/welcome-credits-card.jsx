"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BorderBeam } from "border-beam";
import { MetalFx } from "metal-fx";
import { Check, Gift, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { claimCreatorWelcomeCredits, getCreatorWelcomeCreditsStatus } from "@/actions/credits";
import { getCreatorGetStartedChecklist } from "@/actions/creator-get-started";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  // Cap display under 24:00:00 so a full day never reads as an extra hour
  const capped = Math.min(totalSeconds, 24 * 60 * 60 - 1);
  const hours = Math.floor(capped / 3600);
  const minutes = Math.floor((capped % 3600) / 60);
  const seconds = capped % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Stable countdown from a fixed expiresAt — no fallback flash to 24:00:00. */
function useCountdown(expiresAt) {
  const [remainingMs, setRemainingMs] = useState(null);

  useEffect(() => {
    if (!expiresAt) {
      setRemainingMs(null);
      return undefined;
    }

    const end = new Date(expiresAt).getTime();
    if (Number.isNaN(end)) {
      setRemainingMs(null);
      return undefined;
    }

    const tick = () => setRemainingMs(Math.max(0, end - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  return remainingMs;
}

/** Compact sidebar promo with live 24h countdown. Claiming opens the get-started checklist. */
export function SidebarWelcomeCreditsPromo() {
  const [offer, setOffer] = useState(null);
  const [pending, startTransition] = useTransition();
  const { setOpenMobile } = useSidebar();
  const router = useRouter();
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [checklist, setChecklist] = useState(null);
  const [checklistLoading, setChecklistLoading] = useState(false);
  const reward = offer?.reward ?? 100;
  const remainingMs = useCountdown(offer?.expiresAt);
  const expired =
    Boolean(offer?.expired) ||
    (typeof remainingMs === "number" && remainingMs <= 0 && Boolean(offer?.expiresAt));
  const claimed = Boolean(offer?.claimed);
  const timerReady = typeof remainingMs === "number";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await getCreatorWelcomeCreditsStatus();
        if (!cancelled) setOffer(status);
      } catch (error) {
        console.error("Welcome credits status failed:", error);
        if (!cancelled) {
          setOffer({
            eligible: true,
            claimed: false,
            expired: false,
            reward: 100,
            remainingMs: 24 * 60 * 60 * 1000 - 1000,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000 - 1000).toISOString(),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadChecklist = async () => {
    setChecklistLoading(true);
    try {
      setChecklist(await getCreatorGetStartedChecklist());
    } catch (error) {
      console.error("Get-started checklist failed:", error);
      toast.error("Could not load your checklist");
    } finally {
      setChecklistLoading(false);
    }
  };

  const openChecklist = () => {
    setChecklistOpen(true);
    loadChecklist();
  };

  const onClaim = () => {
    startTransition(async () => {
      try {
        const result = await claimCreatorWelcomeCredits();
        setOffer((prev) => ({ ...prev, claimed: true, canClaim: false }));
        toast.success(
          `GH₵ ${result.rewarded} added — unlocks for payout after your first booking`
        );
        openChecklist();
        router.refresh();
      } catch (error) {
        toast.error(error.message || "Could not claim credits");
      }
    });
  };

  const onChecklistNavigate = () => {
    setChecklistOpen(false);
    setOpenMobile(false);
  };

  const blurb = claimed
    ? `GH₵${reward} claimed · unlocks after first booking`
    : expired
      ? `GH₵${reward} welcome offer expired`
      : `Claim GH₵${reward} free credits`;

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
            <Gift className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-xs font-semibold text-white">Credits</p>
              {!claimed && timerReady && !expired ? (
                <p className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-[#8eb7ff]">
                  {formatRemaining(remainingMs)}
                </p>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[11px] leading-snug text-white/65">
              {blurb}
            </p>
          </div>
        </div>
        {!claimed && !expired ? (
          <div className="relative mt-2">
            {pending ? (
              <button
                type="button"
                disabled
                className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-full bg-[#0055ff]/60 px-3 text-[11px] font-semibold text-white"
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                Claiming…
              </button>
            ) : (
              <MetalFx variant="button" preset="chromatic" theme="dark" strength={0.85}>
                <button
                  type="button"
                  onClick={onClaim}
                  className="inline-flex h-7 w-full items-center justify-center rounded-full bg-[#0055ff] px-3 text-[11px] font-semibold text-white transition hover:bg-[#0046d4]"
                >
                  Claim credits
                </button>
              </MetalFx>
            )}
          </div>
        ) : claimed ? (
          <div className="relative mt-2">
            <MetalFx variant="button" preset="chromatic" theme="dark" strength={0.85}>
              <button
                type="button"
                onClick={openChecklist}
                className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-full bg-[#0055ff] px-3 text-[11px] font-semibold text-white transition hover:bg-[#0046d4]"
              >
                <ListChecks className="h-3 w-3" />
                Get started
              </button>
            </MetalFx>
          </div>
        ) : null}
      </div>
    </BorderBeam>

    <Dialog open={checklistOpen} onOpenChange={setChecklistOpen}>
      <DialogContent className="mx-2 max-w-sm gap-0 overflow-hidden rounded-3xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl sm:mx-auto">
        <DialogHeader className="gap-0.5 border-b border-slate-100 px-6 pb-4 pt-5 pr-14 text-left">
          <DialogTitle className="text-[17px] font-semibold leading-tight text-slate-950">
            Get started
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            {claimed
              ? `Your GH₵${reward} is in. Get your first booking.`
              : "Get your first booking"}
          </DialogDescription>
        </DialogHeader>

        {checklistLoading && !checklist ? (
          <div className="flex items-center justify-center py-12 text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : checklist?.items?.length ? (
          <>
            <ul className="max-h-[55vh] space-y-0.5 overflow-y-auto px-3 py-3">
              {checklist.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onChecklistNavigate}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-100"
                  >
                    {item.done ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0055ff] text-white">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="h-6 w-6 shrink-0 rounded-full border border-dashed border-slate-300" />
                    )}
                    <span
                      className={cn(
                        "text-[15px]",
                        item.done
                          ? "text-slate-400 line-through"
                          : "font-medium text-slate-950"
                      )}
                    >
                      {item.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-4 border-t border-slate-100 px-6 py-4">
              <span className="shrink-0 text-sm font-semibold text-[#0055ff]">
                {checklist.completed} of {checklist.total} complete
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e6ecfb]">
                <div
                  className="h-full rounded-full bg-[#0055ff] transition-all"
                  style={{
                    width: `${Math.round((checklist.completed / checklist.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </>
        ) : (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            Your checklist isn&apos;t available right now.
          </p>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}
