"use client";

import Link from "next/link";
import { creatorProfilePath } from "@/lib/creator-profile-url";
import { format, formatDistanceToNow } from "date-fns";
import { BorderBeam } from "border-beam";
import { campaignCategoryLabel } from "@/lib/campaign-categories";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Circle,
  Megaphone,
  MessageCircle,
  Plus,
  Search,
  Users,
  Wallet,
} from "lucide-react";

function money(value) {
  return `GH₵ ${Number(value || 0).toLocaleString("en-GH")}`;
}

/** Layered chrome rim — highlight → mid steel → deep edge → highlight */
const METAL_BORDER = `
  linear-gradient(
    145deg,
    #ffffff 0%,
    #c9d1d9 8%,
    #8b949e 18%,
    #e8ecef 32%,
    #6b7280 48%,
    #f3f4f6 58%,
    #9ca3af 72%,
    #4b5563 86%,
    #d1d5db 94%,
    #ffffff 100%
  )
`;

function MetalCard({
  children,
  className = "",
  theme = "dark",
  radius = 24,
  strength = 0.85,
  duration = 8,
  animated = true,
  rim = 2,
}) {
  const innerRadius = Math.max(radius - rim, 10);
  const frame = (
    <div
      className="relative h-full"
      style={{
        borderRadius: radius,
        padding: rim,
        background: METAL_BORDER,
        boxShadow:
          theme === "dark"
            ? "0 18px 44px -22px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.55)"
            : "0 12px 32px -18px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.9)",
      }}
    >
      <div
        className="relative h-full overflow-hidden"
        style={{
          borderRadius: innerRadius,
          boxShadow:
            theme === "dark"
              ? "inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.45)"
              : "inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(15,23,42,0.06)",
        }}
      >
        {children}
      </div>
    </div>
  );

  if (!animated) {
    return <div className={className}>{frame}</div>;
  }

  return (
    <BorderBeam
      className={className}
      size="md"
      theme={theme}
      colorVariant="mono"
      strength={strength}
      borderRadius={radius}
      duration={duration}
    >
      {frame}
    </BorderBeam>
  );
}

const ORDER_STATUS = {
  REQUESTED: { label: "Chat open", className: "bg-slate-100 text-slate-700" },
  SCHEDULED: { label: "Booked", className: "bg-amber-50 text-amber-700" },
  COMPLETED: { label: "Completed", className: "bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", className: "bg-rose-50 text-rose-600" },
};

function budgetLabel(campaign) {
  const min = campaign.budgetMin;
  const max = campaign.budgetMax;
  if (min == null && max == null) return null;
  if (min != null && max != null && Number(min) !== Number(max)) {
    return `${money(min)} – ${Number(max).toLocaleString("en-GH")}`;
  }
  return money(min ?? max);
}

function deadlineLabel(deadline) {
  if (!deadline) return null;
  const end = new Date(deadline);
  if (Number.isNaN(end.getTime())) return null;
  const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
  if (days < 0) return "Deadline passed";
  if (days === 0) return "Due today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

function initials(name) {
  return (
    String(name || "P")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "P"
  );
}

function ProfileSetupCard({ setup }) {
  if (!setup || setup.complete) return null;
  return (
    <section className="mb-4 rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-950">Set up your profile</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {setup.done} of {setup.total} done · takes about a minute
          </p>
        </div>
        <Link href="/client/settings" className="inline-flex h-9 items-center rounded-full bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800">
          Finish setup
        </Link>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-slate-950 transition-all" style={{ width: `${setup.percent}%` }} />
      </div>
      <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
        {setup.steps.map((step) => (
          <li key={step.id}>
            <Link href={step.href} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-slate-50">
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-slate-300" />
              )}
              <span className={step.done ? "text-slate-400" : "font-medium text-slate-800"}>{step.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ClientOverview({ stats, recentAppointments = [], appointments = [], campaigns = [], chats = [], setup = null }) {
  const firstName = (stats?.companyName || "there").trim().split(" ")[0] || "there";
  const activeCampaigns = campaigns.filter((campaign) => campaign.status === "ACTIVE");
  const applications = campaigns.flatMap((campaign) => campaign.applications || []);
  const weekAgo = Date.now() - 7 * 86400000;
  const newApplications = applications.filter((application) => new Date(application.createdAt).getTime() >= weekAgo).length;
  const pendingApplications = applications.filter((application) => application.status === "PENDING").length;

  const booked = appointments.filter((appointment) => appointment.status === "SCHEDULED" || appointment.status === "COMPLETED");
  const bookedCreators = [];
  const seen = new Set();
  for (const appointment of booked) {
    const creator = appointment.creator;
    if (!creator?.id || seen.has(creator.id)) continue;
    seen.add(creator.id);
    bookedCreators.push(creator);
  }
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const bookedThisMonth = booked.filter((appointment) => new Date(appointment.startTime) >= monthStart).length;

  const recentOrders = [...(recentAppointments.length ? recentAppointments : appointments)]
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
    .slice(0, 4);

  return (
    <div className="-m-3 min-h-full w-full min-w-0 !max-w-none bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-slate-950 md:text-xl">
            Welcome, {firstName}
          </h1>
          <p className="text-sm text-slate-400">Campaigns, orders, and messages.</p>
        </div>
        <Link
          href="/client/campaigns?create=true"
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Post a campaign
        </Link>
      </div>

      <ProfileSetupCard setup={setup} />

      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <MetalCard className="h-full" theme="dark" strength={0.95} duration={9} rim={2.5}>
          <section className="relative h-full overflow-hidden bg-[radial-gradient(120%_80%_at_0%_0%,rgba(255,255,255,0.14),transparent_42%),linear-gradient(145deg,#12141c_0%,#0a0a0a_48%,#1a1d27_100%)] p-6 text-white md:p-8">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
            />
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
              Client workspace
            </p>
            <h2 className="mt-3 max-w-md text-2xl font-semibold tracking-tight md:text-3xl">
              Find the right creators.
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/65">
              Post a campaign, book a session, and keep the brief in one place.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/client/campaigns?create=true" className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-slate-950 shadow-[0_0_0_1px_rgba(255,255,255,0.2)]">
                Post a campaign
              </Link>
              <Link href="/client/talents" className="inline-flex h-10 items-center rounded-full border border-white/25 bg-white/5 px-4 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/10">
                Browse talents
              </Link>
            </div>
          </section>
        </MetalCard>

        <section className="flex h-full flex-col rounded-[24px] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <p className="text-sm text-slate-500">This month</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">{stats?.appointmentsThisMonth ?? 0}</p>
          <p className="text-sm text-slate-400">
            {(stats?.appointmentsThisMonth ?? 0) === 1 ? "session" : "sessions"} on your calendar
          </p>
          <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Upcoming</dt>
              <dd className="font-semibold text-slate-900">{stats?.upcomingAppointments ?? 0}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Completed</dt>
              <dd className="font-semibold text-slate-900">{stats?.completedAppointments ?? 0}</dd>
            </div>
          </dl>
          <Link
            href="/client/bookings"
            className="mt-auto inline-flex h-10 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white hover:bg-slate-800"
          >
            View orders
          </Link>
        </section>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Megaphone}
          label="Active campaigns"
          value={activeCampaigns.length}
          hint={newApplications > 0 ? `${newApplications} new this week` : pendingApplications > 0 ? `${pendingApplications} waiting` : "Open campaigns"}
          href="/client/campaigns"
        />
        <Stat
          icon={Users}
          label="Booked talents"
          value={bookedCreators.length}
          hint={bookedThisMonth > 0 ? `${bookedThisMonth} sessions this month` : "Scheduled or completed"}
          href="/client/bookings"
        />
        <Stat
          icon={Wallet}
          label="Recorded spend"
          value={money(stats?.totalSpent)}
          hint="Credits, products, and confirmed media"
          href="/client/payouts"
        />
        <Stat
          icon={CheckCircle2}
          label="Upcoming"
          value={stats?.upcomingAppointments ?? 0}
          hint="Paid sessions still ahead"
          href="/client/bookings"
        />
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_260px]">
        <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <SectionTitle title="Active campaigns" href="/client/campaigns" />
          {activeCampaigns.length > 0 ? (
            <ul className="space-y-3">
              {activeCampaigns.slice(0, 3).map((campaign) => {
                const apps = campaign.applications || [];
                const pending = apps.filter((application) => application.status === "PENDING").length;
                const accepted = apps.filter((application) => application.status === "ACCEPTED").length;
                const budget = budgetLabel(campaign);
                const due = deadlineLabel(campaign.deadline);
                return (
                  <li key={campaign.id} className="rounded-2xl bg-[#f7f8fc] p-3">
                    <div className="flex gap-3">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {campaign.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={campaign.imageUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-sm font-semibold text-slate-700">
                            {initials(campaign.brand || campaign.title)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-950">{campaign.title || "Untitled campaign"}</p>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Active</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {[campaign.brand, campaignCategoryLabel(campaign)].filter(Boolean).join(" · ")}
                          {budget ? ` · ${budget}` : ""}
                          {due ? ` · ${due}` : ""}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                          <span>{apps.length} applications</span>
                          <span>{pending} pending</span>
                          <span>{accepted} accepted</span>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty label="No active campaigns yet." href="/client/campaigns?create=true" action="Post a campaign" />
          )}
        </section>

        <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <SectionTitle title="Orders" href="/client/bookings" />
          {recentOrders.length > 0 ? (
            <ul className="space-y-3">
              {recentOrders.map((order) => {
                const status = ORDER_STATUS[order.status] || { label: order.status || "Open", className: "bg-slate-100 text-slate-600" };
                return (
                  <li key={order.id}>
                    <Link href={`/client/bookings/${order.id}`} className="flex items-center gap-3 rounded-2xl px-1 py-1 hover:bg-[#f7f8fc]">
                      <Avatar name={order.creator?.name} imageUrl={order.creator?.imageUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-950">{order.creator?.name || "Talent"}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {order.creator?.specialty || "Session"}
                          {order.startTime ? ` · ${format(new Date(order.startTime), "d MMM yyyy")}` : ""}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.className}`}>{status.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty label="No orders yet." href="/client/talents" action="Browse talents" />
          )}
        </section>

        <MetalCard theme="dark" strength={0.95} duration={7} rim={2.5}>
          <section className="relative overflow-hidden bg-[radial-gradient(90%_70%_at_100%_0%,rgba(255,255,255,0.1),transparent_45%),linear-gradient(180deg,#171a22_0%,#0a0a0a_100%)] p-4 text-white">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
            <h2 className="text-base font-semibold">Quick actions</h2>
            <div className="mt-3 space-y-2">
              <Quick href="/client/campaigns?create=true" icon={Plus} label="Post a campaign" />
              <Quick href="/client/talents" icon={Search} label="Browse talents" />
              <Quick href="/client/bookings" icon={Calendar} label="View orders" />
              <Quick href="/messages" icon={MessageCircle} label="Open messages" />
            </div>
          </section>
        </MetalCard>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <SectionTitle title="Booked talents" href="/client/bookings" />
          {bookedCreators.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {bookedCreators.slice(0, 4).map((creator) => (
                <li key={creator.id} className="rounded-2xl bg-[#f7f8fc] p-3 text-center">
                  <Avatar name={creator.name} imageUrl={creator.imageUrl} className="mx-auto h-14 w-14 text-sm" />
                  <p className="mt-2 truncate text-sm font-semibold text-slate-950">{creator.name || "Talent"}</p>
                  <p className="truncate text-xs text-slate-400">{creator.specialty || "Creator"}</p>
                  <Link
                    href={creatorProfilePath(creator)}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    View profile
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty label="Talents you book will show up here." href="/client/talents" action="Browse talents" />
          )}
        </section>

        <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <SectionTitle title="Recent messages" href="/messages" />
          {chats.length > 0 ? (
            <ul className="space-y-3">
              {chats.slice(0, 4).map((chat) => (
                <li key={chat.appointmentId}>
                  <Link href={`/messages/${chat.appointmentId}`} className="flex items-center gap-3 rounded-2xl px-1 py-1 hover:bg-[#f7f8fc]">
                    <Avatar name={chat.other?.name} imageUrl={chat.other?.imageUrl} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-950">{chat.other?.name || "Payollar user"}</span>
                        {chat.lastMessage?.createdAt ? (
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatDistanceToNow(new Date(chat.lastMessage.createdAt), { addSuffix: false })}
                          </span>
                        ) : null}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {chat.lastMessage?.body || "No messages yet"}
                      </span>
                    </span>
                    {chat.unread > 0 ? (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-950 px-1.5 text-[11px] font-semibold text-white">
                        {chat.unread}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty label="No messages yet." href="/client/talents" action="Browse talents" />
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, hint, href }) {
  return (
    <Link
      href={href}
      className="block rounded-2xl bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition hover:shadow-[0_10px_28px_rgba(15,23,42,0.07)]"
    >
      <span className="flex items-center justify-between">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-950 text-white">
          <Icon className="h-4 w-4" />
        </span>
        <ArrowUpRight className="h-4 w-4 text-slate-300" />
      </span>
      <p className="mt-3 text-xs text-slate-400">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold tabular-nums text-slate-950">{value}</p>
      <p className="mt-1 truncate text-[11px] text-slate-400">{hint}</p>
    </Link>
  );
}

function SectionTitle({ title, href }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-base font-semibold text-slate-950">{title}</h2>
      <Link href={href} className="text-sm font-medium text-slate-950 hover:text-slate-700">
        View all
      </Link>
    </div>
  );
}

function Quick({ href, icon: Icon, label }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.07] px-3 py-3 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.12]"
    >
      <span className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-white/80" />
        {label}
      </span>
      <ArrowUpRight className="h-4 w-4 text-white/50" />
    </Link>
  );
}

function Avatar({ name, imageUrl, className = "h-10 w-10 text-xs" }) {
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 font-semibold text-slate-700 ${className}`}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

function Empty({ label, href, action }) {
  return (
    <div className="px-2 py-8 text-center text-sm text-slate-400">
      <p>{label}</p>
      <Link href={href} className="mt-2 inline-block font-medium text-slate-950 hover:text-slate-700">
        {action}
      </Link>
    </div>
  );
}
