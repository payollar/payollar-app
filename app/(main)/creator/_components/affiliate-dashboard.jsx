"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  BadgeCheck,
  Check,
  Clock3,
  Copy,
  Facebook,
  Gift,
  Hourglass,
  Link2,
  Loader2,
  MessageCircle,
  Pencil,
  Share2,
  Sparkles,
  Twitter,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CreatorPageShell, creatorCardClass } from "./creator-page-shell";
import { cn } from "@/lib/utils";
import { affiliateLink, creditsToGhs, shareText, validateCustomReferralCode } from "@/lib/affiliate";
import { checkReferralCode, updateReferralCode } from "@/actions/affiliate";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function Avatar({ name, imageUrl }) {
  if (imageUrl) return <img src={imageUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-sm font-semibold text-[#0055ff]">
      {(name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className={cn(creatorCardClass, "p-3.5 sm:p-4")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{label}</p>
        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#eef4ff] text-[#0055ff]">
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-950">{value}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}

export function AffiliateDashboard({ data }) {
  const router = useRouter();
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [inviteCount, setInviteCount] = useState(10);
  const [codeDraft, setCodeDraft] = useState(data?.code || "");
  const [codeState, setCodeState] = useState({ status: "idle", message: "" });
  const [savingCode, setSavingCode] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setCodeDraft(data?.code || "");
    setCodeState({ status: "idle", message: "" });
  }, [data?.code]);

  const normalizedDraft = (codeDraft || "").trim().toUpperCase();
  const formatCheck = validateCustomReferralCode(normalizedDraft);
  const previewLink = formatCheck.ok ? affiliateLink(formatCheck.value, origin || "https://payollar.com") : null;
  const isCurrentCode = normalizedDraft === (data?.code || "");

  useEffect(() => {
    if (!normalizedDraft || isCurrentCode) {
      setCodeState({ status: "idle", message: "" });
      return;
    }
    if (!formatCheck.ok) {
      setCodeState({ status: "invalid", message: formatCheck.error });
      return;
    }
    let cancelled = false;
    setCodeState({ status: "checking", message: "Checking availability…" });
    const timer = window.setTimeout(async () => {
      try {
        const result = await checkReferralCode(normalizedDraft);
        if (cancelled) return;
        if (!result.ok) {
          setCodeState({ status: "invalid", message: result.error || "Can't use that code." });
        } else if (result.available) {
          setCodeState({ status: "available", message: "Available — this will be your invite code." });
        } else {
          setCodeState({ status: "taken", message: "Taken — add a number or word to make it yours." });
        }
      } catch {
        if (!cancelled) setCodeState({ status: "invalid", message: "Couldn't check that code right now." });
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedDraft, isCurrentCode, formatCheck.ok, formatCheck.error, formatCheck.value]);

  const link = useMemo(() => affiliateLink(data?.code || "", origin || "https://payollar.com"), [data?.code, origin]);
  const message = useMemo(() => shareText(data?.code || "", origin || "https://payollar.com"), [data?.code, origin]);

  const estimate = useMemo(() => {
    const perReferral = 50;
    const milestones = Math.floor(inviteCount / 5) * 50;
    return { credits: inviteCount * perReferral + milestones, milestones };
  }, [inviteCount]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Invite link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed — select the link and copy it manually");
    }
  };

  const saveCode = async () => {
    if (!formatCheck.ok || codeState.status !== "available" || savingCode) return;
    setSavingCode(true);
    try {
      const result = await updateReferralCode(formatCheck.value);
      if (result?.success) {
        toast.success(`Invite code set to ${result.code}. Share your new link!`);
        setCodeModalOpen(false);
        router.refresh();
      } else {
        throw new Error(result?.error || "Couldn't save your code.");
      }
    } catch (error) {
      toast.error(error?.message || "Couldn't save your code.");
    } finally {
      setSavingCode(false);
    }
  };

  const tier = data?.tier || { current: { label: "Starter" }, next: null };
  const qualified = data?.qualifiedCount || 0;
  const nextMin = tier?.next?.min || null;
  const progress = nextMin ? Math.min(100, Math.round((qualified / nextMin) * 100)) : 100;

  return (
    <CreatorPageShell
      eyebrow="Creator Affiliate"
      title="Invite creators & brands. Earn credits."
      description="Share your personal link. When a creator you invite gets verified, or a client you invite posts their first live campaign, you earn credits that cash out through your payout page — no pay-per-click, no fake numbers."
      actions={
        <Link
          href="/creator/payouts"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-black sm:h-10 sm:w-auto"
        >
          <Wallet className="h-4 w-4" />
          View payouts
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat icon={Gift} label="Earned so far" value={creditsToGhs(data?.earnedCredits || 0)} hint="Withdrawable via payouts" />
          <Stat icon={BadgeCheck} label="Qualified referrals" value={qualified.toLocaleString()} hint={`${data?.pendingCount || 0} pending qualification`} />
          <Stat icon={Users} label="Total invites" value={(data?.total || 0).toLocaleString()} hint={`${data?.conversion || 0}% convert to qualified`} />
          <Stat icon={Sparkles} label="Your tier" value={tier?.current?.label || "Starter"} hint={tier?.next ? `${tier.next.min - qualified} more to ${tier.next.label}` : "Top tier reached"} />
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
          <section className={cn(creatorCardClass, "p-4 sm:p-5")}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-950">Your invite link</h2>
              <button
                type="button"
                onClick={() => {
                  setCodeDraft(data?.code || "");
                  setCodeState({ status: "idle", message: "" });
                  setCodeModalOpen(true);
                }}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                aria-label={`Edit referral code, currently ${data?.code || "none"}`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit code
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Anyone who signs up from this link counts as your referral for 30 days.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f8fc] px-3 py-2.5">
                <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate text-sm font-medium text-slate-800">{link}</span>
              </div>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-black sm:h-11"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:px-4 sm:text-sm"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                WhatsApp
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:px-4 sm:text-sm"
              >
                <Twitter className="h-4 w-4 shrink-0 text-slate-900" />
                Post on X
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:px-4 sm:text-sm"
              >
                <Facebook className="h-4 w-4 shrink-0 text-[#1877F2]" />
                Facebook
              </a>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-950">Road to {tier?.next?.label || tier?.current?.label}</h3>
                <span className="text-xs text-slate-500">{qualified} / {nextMin || qualified}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-gradient-to-r from-[#6d28d9] to-[#0055ff] transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#f7f8fc] p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                  <BadgeCheck className="h-4 w-4 text-[#0055ff]" /> Creator referrals
                </p>
                <p className="mt-1 text-sm text-slate-500">Invite verifies →</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">50 credits <span className="text-xs font-normal text-slate-500">for you</span></p>
                <p className="text-sm text-slate-500">They get 25 bonus credits after their first booking.</p>
              </div>
              <div className="rounded-2xl bg-[#f7f8fc] p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                  <Users className="h-4 w-4 text-[#6d28d9]" /> Client referrals
                </p>
                <p className="mt-1 text-sm text-slate-500">First live campaign →</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">40 credits <span className="text-xs font-normal text-slate-500">for you</span></p>
                <p className="text-sm text-slate-500">They get 10 bonus credits after their first booking.</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Plus <span className="font-medium text-slate-600">50 milestone credits</span> every 5 qualified referrals. Credits become withdrawable via your payout page.
            </p>
          </section>

          <aside className="space-y-4">
            <section className={cn(creatorCardClass, "p-4 sm:p-5")}>
              <h2 className="text-base font-semibold text-slate-950">Earnings calculator</h2>
              <p className="mt-1 text-sm text-slate-500">Drag to see what qualified invites could earn you.</p>
              <p className="mt-4 text-center text-2xl font-semibold tabular-nums text-slate-950 sm:text-3xl">{creditsToGhs(estimate.credits)}</p>
              <p className="mt-1 text-center text-xs text-slate-400">
                {inviteCount} invites · includes {creditsToGhs(estimate.milestones)} in milestone bonuses
              </p>
              <input
                type="range"
                min={1}
                max={50}
                value={inviteCount}
                onChange={(event) => setInviteCount(Number(event.target.value))}
                className="mt-2 h-10 w-full cursor-pointer accent-[#0055ff]"
                aria-label="Number of qualified invites"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>1 invite</span>
                <span>50 invites</span>
              </div>
              <p className="mt-3 rounded-xl bg-[#f7f8fc] px-3 py-2 text-center text-xs text-slate-500">
                Estimate uses the 50-credit creator rate. Client referrals earn 40 each.
              </p>
            </section>

            <section className={cn(creatorCardClass, "p-4 sm:p-5")}>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-950">
                <Share2 className="h-4 w-4 text-[#0055ff]" /> How it works
              </h2>
              <ol className="mt-3 space-y-3 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-xs font-semibold text-[#0055ff]">1</span>
                  Share your link with creators or brands.
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-xs font-semibold text-[#0055ff]">2</span>
                  They sign up through it — we remember for 30 days.
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-xs font-semibold text-[#0055ff]">3</span>
                  They qualify (verified / first campaign) and credits land in your wallet.
                </li>
              </ol>
            </section>
          </aside>
        </div>

        <section className={cn(creatorCardClass, "overflow-hidden")}>
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="text-base font-semibold text-slate-950">Recent referrals</h2>
            <p className="text-sm text-slate-500">The people who joined with your link, newest first.</p>
          </div>
          {data?.referrals?.length === 0 ? (
            <div className="px-4 py-10 text-center sm:px-5">
              <Hourglass className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">No referrals yet</p>
              <p className="mt-1 text-sm text-slate-500">Share your link above and watch this fill up. Signups land here as “Pending”.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data?.referrals?.map((referral) => {
                const person = referral.referred || {};
                const qualifiedRow = referral.status === "QUALIFIED";
                return (
                  <li key={referral.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5">
                    <Avatar name={person.name} imageUrl={person.imageUrl} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-950">{person.name || "New user"}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {person.role === "CREATOR" ? `Creator${person.specialty ? ` · ${person.specialty}` : ""}` : "Client"}
                        {" · "}
                        {format(new Date(referral.createdAt), "MMM d, yyyy")}
                        {qualifiedRow ? ` · qualified ${format(new Date(referral.qualifiedAt), "MMM d")}` : " · awaiting qualification"}
                      </p>
                    </div>
                    {qualifiedRow ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <Check className="h-3 w-3" />
                        {referral.rewardCredits} credits
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                        <Clock3 className="h-3 w-3" />
                        Pending
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <p className="text-center text-xs leading-relaxed text-slate-400">
          Fair use: one referral per person, no self-referrals, rewards only on real qualification. Credits from referrals withdraw like other earnings via your payout page.
        </p>
      </div>

      <Dialog open={codeModalOpen} onOpenChange={(open) => { if (!savingCode) setCodeModalOpen(open); }}>
        <DialogContent data-theme="light" className="max-h-[90dvh] max-w-md overflow-y-auto border-slate-200 bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-slate-950">Edit invite code</DialogTitle>
            <DialogDescription className="text-slate-500">
              Pick a memorable code — your stage name or handle works great.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Current code</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">{data?.code || "—"}</p>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium uppercase tracking-wide text-slate-400">ref=</span>
              <input
                value={codeDraft}
                onChange={(event) => setCodeDraft(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 20))}
                placeholder="YOUR-NAME"
                maxLength={20}
                autoComplete="off"
                autoFocus
                aria-label="Custom referral code"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-3 text-sm font-semibold uppercase tracking-wide text-slate-950 outline-none placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-[#0055ff] focus:ring-2 focus:ring-[#0055ff]/20"
              />
            </div>
            <p className="text-xs text-slate-500">4–20 letters, numbers, hyphens or underscores.</p>
            {codeState.status !== "idle" ? (
              <p
                className={cn(
                  "flex items-center gap-1.5 text-xs font-medium",
                  codeState.status === "available" && "text-emerald-600",
                  (codeState.status === "taken" || codeState.status === "invalid") && "text-red-600",
                  codeState.status === "checking" && "text-slate-500"
                )}
              >
                {codeState.status === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {codeState.status === "available" ? <Check className="h-3.5 w-3.5" /> : null}
                {(codeState.status === "taken" || codeState.status === "invalid") ? <X className="h-3.5 w-3.5" /> : null}
                {codeState.message}
              </p>
            ) : null}
            {previewLink && codeState.status === "available" ? (
              <p className="truncate text-xs text-slate-400">New link: {previewLink}</p>
            ) : null}
            <p className="rounded-xl bg-[#f7f8fc] px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Saving replaces your current code — old links with it will stop working, so share the new link everywhere. Referrals you already earned are unaffected.
            </p>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setCodeModalOpen(false)}
              disabled={savingCode}
              className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveCode}
              disabled={savingCode || codeState.status !== "available"}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {savingCode ? "Saving…" : "Save code"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CreatorPageShell>
  );
}
