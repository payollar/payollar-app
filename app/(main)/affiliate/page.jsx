import Link from "next/link";
import { ArrowRight, BadgeCheck, Gift, Link2, ShieldCheck, Users, Wallet } from "lucide-react";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { getPublicAffiliateStats } from "@/actions/affiliate";
import { creditsToGhs } from "@/lib/affiliate";

export const dynamic = "force-dynamic";

const REWARDS = [
  {
    icon: BadgeCheck,
    title: "Creator referrals",
    line: "They get verified",
    value: "50 credits",
    note: "Plus 25 bonus credits for them after their first booking.",
  },
  {
    icon: Users,
    title: "Client referrals",
    line: "First live campaign",
    value: "40 credits",
    note: "Plus 10 bonus credits for them after their first booking.",
  },
  {
    icon: Gift,
    title: "Milestone bonus",
    line: "Every 5 qualified invites",
    value: "+50 credits",
    note: "Stacked on top of referral rewards.",
  },
];

const STEPS = [
  {
    icon: Link2,
    title: "Share your link",
    body: "You get a personal invite link the moment you join as a creator. Send it anywhere — chats, posts, bios.",
  },
  {
    icon: ShieldCheck,
    title: "They join & qualify",
    body: "We remember the invite for 30 days. A creator qualifies when verified, a client when they post a live campaign.",
  },
  {
    icon: Wallet,
    title: "Credits hit your wallet",
    body: "Rewards are credits (1 ≈ GH₵1) in the same wallet you already use, withdrawable to bank or MoMo.",
  },
];

export default async function AffiliateLandingPage() {
  const [auth, stats] = await Promise.all([
    getAuthUserId().catch(() => null),
    getPublicAffiliateStats().catch(() => ({ qualified: 0, pending: 0, totalCreditsPaid: 0, creators: 0 })),
  ]);
  const signedIn = Boolean(auth?.userId);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-4 md:pt-8">
      <section className="overflow-hidden rounded-[28px] bg-slate-950 p-6 text-white md:p-10">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white/80">
          <Gift className="h-3.5 w-3.5" />
          Creator Affiliate Program
        </p>
        <h1 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight md:text-5xl">
          Your network is your income stream.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300 md:text-base">
          Invite creators and brands to Payollar and earn credits for every one who qualifies.
          No pay-per-click, no ad spend — just real people who start working.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={signedIn ? "/creator/affiliate" : "/sign-up"}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-slate-950 hover:bg-slate-100"
          >
            {signedIn ? "Open my affiliate dashboard" : "Join as a creator"}
            <ArrowRight className="h-4 w-4" />
          </Link>
          {!signedIn ? (
            <Link
              href="/creator/affiliate"
              className="inline-flex h-11 items-center justify-center rounded-full border border-white/20 px-5 text-sm font-semibold text-white hover:bg-white/10"
            >
              See how it works
            </Link>
          ) : null}
        </div>
        <div className="mt-8 grid grid-cols-3 gap-3 border-t border-white/10 pt-6">
          <div>
            <p className="text-xl font-semibold tabular-nums sm:text-2xl md:text-3xl">{stats.qualified.toLocaleString()}</p>
            <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">Qualified referrals</p>
          </div>
          <div>
            <p className="text-xl font-semibold tabular-nums sm:text-2xl md:text-3xl">{creditsToGhs(stats.totalCreditsPaid)}</p>
            <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">Credits earned by creators</p>
          </div>
          <div>
            <p className="text-xl font-semibold tabular-nums sm:text-2xl md:text-3xl">{stats.pending.toLocaleString()}</p>
            <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">Pending qualification</p>
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-3 md:grid-cols-3">
        {REWARDS.map((reward) => (
          <div key={reward.title} className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#0055ff]">
              <reward.icon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-slate-950">{reward.title}</p>
            <p className="mt-0.5 text-xs text-slate-400">{reward.line}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{reward.value}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{reward.note}</p>
          </div>
        ))}
      </section>

      <section className="mt-5 rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] md:p-8">
        <h2 className="text-lg font-semibold text-slate-950">How it works</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div key={step.title} className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#6d28d9] text-white">
                <step.icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {index + 1}. {step.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl bg-[#f7f8fc] p-4 sm:flex-row sm:items-center">
          <p className="text-sm text-slate-600">
            {signedIn
              ? "Your personal invite link and live stats are waiting in your dashboard."
              : "Create your creator profile and your invite link is ready instantly. Keep the link handy — verification takes you from pending to paid."}
          </p>
          <Link
            href={signedIn ? "/creator/affiliate" : "/sign-up"}
            className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-black sm:w-auto"
          >
            {signedIn ? "Open dashboard" : "Start earning"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          Fair use: one referral per person, no self-referrals, and rewards only on real qualification (a verified creator or a client&apos;s first live campaign). Credits withdraw through the same payout flow as other earnings.
        </p>
      </section>
    </div>
  );
}
