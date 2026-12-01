"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  CreditCard,
  FileText,
  Megaphone,
  Package,
  Percent,
  Radio,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { UsersDashboard } from "./components/users-dashboard";
import { PendingDoctors } from "./components/pending-doctors";
import { VerifiedDoctors } from "./components/verified-doctors";
import { PendingPayouts } from "./components/pending-payouts";
import { BookingPayments } from "./components/booking-payments";
import { PendingMediaAgencies } from "./components/pending-media-agencies";
import { VerifiedMediaAgencies } from "./components/verified-media-agencies";
import { DisputesDashboard } from "./components/disputes-dashboard";
import { CampaignsMonitor } from "./components/campaigns-monitor";
import { EventsReview } from "./components/events-review";
import { EventPayouts } from "./components/event-payouts";
import {
  AdminFeaturePanel,
  AnalyticsDashboard,
} from "./_components/analytics-dashboard";

function money(value) {
  return `GH₵ ${Number(value || 0).toLocaleString("en-GH", { maximumFractionDigits: 0 })}`;
}

function MediaAgenciesAdmin({ pending, verified }) {
  const [verifiedAgencies, setVerifiedAgencies] = useState(verified || []);

  useEffect(() => {
    setVerifiedAgencies(verified || []);
  }, [verified]);

  const listingStats = verifiedAgencies.reduce(
    (acc, agency) => {
      for (const listing of agency.listings || []) {
        const status = String(listing.status || "").toUpperCase();
        acc.total += 1;
        if (status === "ACTIVE") acc.live += 1;
        else if (status === "INACTIVE") acc.paused += 1;
      }
      return acc;
    },
    { total: 0, live: 0, paused: 0 }
  );

  const mediaStatCards = [
    {
      label: "Pending",
      value: pending.length,
      hint: "Awaiting review",
      accent: "bg-amber-500",
    },
    {
      label: "Verified",
      value: verifiedAgencies.length,
      hint: "Approved agencies",
      accent: "bg-emerald-500",
    },
    {
      label: "Live listings",
      value: listingStats.live,
      hint: "Visible on marketplace",
      accent: "bg-[#0055ff]",
    },
    {
      label: "Paused listings",
      value: listingStats.paused,
      hint: `${listingStats.total} listings total`,
      accent: "bg-slate-400",
    },
  ];

  return (
    <div className="-m-3 min-h-full space-y-4 bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:space-y-5 md:p-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-950 md:text-xl">
          Media agencies
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Approve new partners, then pause any listing that should come off the
          marketplace without deleting it.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {mediaStatCards.map((card) => (
          <section
            key={card.label}
            className="rounded-[22px] border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <span
                className={`h-2 w-2 rounded-full ${card.accent}`}
                aria-hidden
              />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-slate-950">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-400">{card.hint}</p>
          </section>
        ))}
      </div>
      <PendingMediaAgencies agencies={pending} />
      <VerifiedMediaAgencies
        agencies={verifiedAgencies}
        onAgenciesChange={setVerifiedAgencies}
      />
    </div>
  );
}

function AdminPageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams?.get("tab") || "dashboard";
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [
          usersRes,
          statsRes,
          pendingDoctorsRes,
          verifiedDoctorsRes,
          pendingPayoutsRes,
          pendingAgenciesRes,
          verifiedAgenciesRes,
          analyticsRes,
          disputesRes,
          campaignsRes,
          eventsRes,
        ] = await Promise.all([
          fetch("/api/admin/users?page=1&limit=50").then((r) => r.json()),
          fetch("/api/admin/stats").then((r) => r.json()),
          fetch("/api/admin/pending-doctors").then((r) => r.json()),
          fetch("/api/admin/verified-doctors").then((r) => r.json()),
          fetch("/api/admin/pending-payouts").then((r) => r.json()),
          fetch("/api/admin/pending-agencies").then((r) => r.json()),
          fetch("/api/admin/verified-agencies").then((r) => r.json()),
          fetch("/api/admin/analytics").then((r) => r.json()),
          fetch("/api/admin/disputes").then((r) => r.json()),
          fetch("/api/admin/campaigns").then((r) => r.json()),
          fetch("/api/admin/events").then((r) => r.json()),
        ]);

        setData({
          users: usersRes.success ? usersRes : null,
          stats: statsRes.success ? statsRes.stats : null,
          pendingDoctors: pendingDoctorsRes.success ? pendingDoctorsRes : null,
          verifiedDoctors: verifiedDoctorsRes.success ? verifiedDoctorsRes : null,
          pendingPayouts: pendingPayoutsRes.success ? pendingPayoutsRes : null,
          pendingAgencies: pendingAgenciesRes.success ? pendingAgenciesRes : null,
          verifiedAgencies: verifiedAgenciesRes.success ? verifiedAgenciesRes : null,
          analytics: analyticsRes.success ? analyticsRes.analytics : null,
          disputes: disputesRes.success ? disputesRes : null,
          campaigns: campaignsRes.success ? campaignsRes.campaigns : null,
          events: eventsRes.success ? eventsRes.events : null,
        });
      } catch (error) {
        console.error("Failed to fetch admin data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 md:-m-6 md:p-5">
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]"
            />
          ))}
        </div>
      </div>
    );
  }

  const analytics = data?.analytics;

  if (!tab || tab === "dashboard") {
    return <AnalyticsDashboard analytics={analytics} focus="overview" />;
  }

  if (tab === "analytics") {
    return <AnalyticsDashboard analytics={analytics} focus="analytics" />;
  }

  if (tab === "users") {
    return (
      <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
        <UsersDashboard
          initialUsers={data?.users?.users || []}
          initialStats={data?.stats || {}}
          initialPagination={data?.users?.pagination || {}}
        />
      </div>
    );
  }

  if (tab === "pending") {
    return (
      <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
        <PendingDoctors doctors={data?.pendingDoctors?.doctors || []} />
      </div>
    );
  }

  if (tab === "talents") {
    return (
      <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
        <VerifiedDoctors doctors={data?.verifiedDoctors?.doctors || []} />
      </div>
    );
  }

  if (tab === "payouts") {
    return (
      <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 text-slate-900 md:-m-6 md:p-5">
        <PendingPayouts payouts={data?.pendingPayouts?.payouts || []} />
      </div>
    );
  }

  if (tab === "booking-payments") {
    return (
      <BookingPayments transactions={analytics?.transactions || null} />
    );
  }

  if (tab === "disputes") {
    return (
      <DisputesDashboard
        initialDisputes={data?.disputes?.disputes || []}
        initialStats={data?.disputes?.stats || {}}
      />
    );
  }

  if (tab === "media-agencies") {
    return (
      <MediaAgenciesAdmin
        pending={data?.pendingAgencies?.agencies || []}
        verified={data?.verifiedAgencies?.agencies || []}
      />
    );
  }

  if (tab === "events") {
    const events = data?.events || [];
    const countBy = (status) => events.filter((event) => event.status === status).length;
    return (
      <AdminFeaturePanel
        title="Events & sponsorship"
        description="Review new events before they go live, then track cash and in-kind value separately."
        metrics={[
          {
            icon: FileText,
            label: "Waiting for review",
            value: countBy("PENDING_REVIEW"),
            hint: "Approve or reject below",
          },
          {
            icon: Megaphone,
            label: "Live events",
            value: countBy("PUBLISHED"),
            hint: `${events.length} submitted in total`,
          },
          {
            icon: FileText,
            label: "Cash raised",
            value: money(events.reduce((sum, event) => sum + (event.cashRaised || 0), 0)),
            hint: "Agreed cash partnerships only",
          },
          {
            icon: FileText,
            label: "In-kind committed (est.)",
            value: money(events.reduce((sum, event) => sum + (event.inKindCommitted || 0), 0)),
            hint: "Estimated value, not cash",
          },
        ]}
        links={[
          { href: "/events", label: "View marketplace" },
          { href: "/admin?tab=campaigns", label: "View campaigns" },
        ]}
      >
        <EventsReview events={events} />
        <EventPayouts />
      </AdminFeaturePanel>
    );
  }

  if (tab === "campaigns") {
    return (
      <AdminFeaturePanel
        title="Campaigns & delivery"
        description="Campaign pipeline, applications, and submitted delivery reports."
        metrics={[
          {
            icon: Megaphone,
            label: "Active campaigns",
            value: analytics?.campaigns?.active || 0,
            hint: `${analytics?.campaigns?.total || 0} total campaigns`,
          },
          {
            icon: FileText,
            label: "Pending applications",
            value: analytics?.applications?.pending || 0,
            hint: "Waiting on brands / agencies",
          },
          {
            icon: FileText,
            label: "Accepted hires",
            value: analytics?.applications?.accepted || 0,
            hint: "Ready for delivery or logistics",
          },
          {
            icon: FileText,
            label: "Reports submitted",
            value: analytics?.delivery?.submitted || 0,
            hint: "Delivery reports in review",
          },
        ]}
        links={[
          { href: "/admin?tab=logistics", label: "View logistics" },
          { href: "/admin?tab=talents", label: "View talents" },
        ]}
      >
        <CampaignsMonitor campaigns={data?.campaigns || []} />
      </AdminFeaturePanel>
    );
  }

  if (tab === "logistics") {
    return (
      <AdminFeaturePanel
        title="Product logistics"
        description="Self-managed kit shipments across gift and returnable flows."
        metrics={[
          {
            icon: Truck,
            label: "Total shipments",
            value: analytics?.logistics?.total || 0,
            hint: "All logistics records",
          },
          {
            icon: Truck,
            label: "Need attention",
            value: analytics?.logistics?.attention || 0,
            hint: "Problems or return requests",
          },
          {
            icon: Truck,
            label: "Return requests",
            value: analytics?.logistics?.returns || 0,
            hint: "Creators requesting returns",
          },
          {
            icon: Package,
            label: "Accepted hires",
            value: analytics?.applications?.accepted || 0,
            hint: "Source applications for kits",
          },
        ]}
        links={[
          { href: "/admin?tab=campaigns", label: "Campaigns" },
          { href: "/admin?tab=dashboard", label: "Back to dashboard" },
        ]}
      />
    );
  }

  if (tab === "negotiations") {
    return (
      <AdminFeaturePanel
        title="Media negotiations"
        description="Discount threads between clients and media stations."
        metrics={[
          {
            icon: Percent,
            label: "Total negotiations",
            value: analytics?.negotiations?.total || 0,
            hint: "All media discount threads",
          },
          {
            icon: Percent,
            label: "Open / countered",
            value: analytics?.negotiations?.open || 0,
            hint: "Needs station or client action",
          },
          {
            icon: Package,
            label: "Pending bookings",
            value: analytics?.mediaBookings?.pending || 0,
            hint: "Listing + rate-card requests",
          },
          {
            icon: Radio,
            label: "Published rate cards",
            value: analytics?.mediaBookings?.publishedRateCards || 0,
            hint: `${analytics?.mediaBookings?.totalRateCards || 0} total rate cards`,
          },
        ]}
        links={[
          { href: "/admin?tab=media-agencies", label: "Media agencies" },
          { href: "/admin?tab=marketplace", label: "Marketplace" },
        ]}
      />
    );
  }

  if (tab === "marketplace") {
    return (
      <AdminFeaturePanel
        title="Digital marketplace"
        description="Coming soon. Live transaction value on the overview is talent invoices, media bookings, and campaign hires only."
        metrics={[
          {
            icon: ShoppingBag,
            label: "Active products",
            value: analytics?.products?.active || 0,
            hint: `${analytics?.products?.total || 0} total products`,
          },
          {
            icon: Package,
            label: "Completed sales",
            value: analytics?.marketplace?.completed || 0,
            hint: money(analytics?.marketplace?.revenue),
          },
          {
            icon: Package,
            label: "Pending sales",
            value: analytics?.marketplace?.pending || 0,
            hint: "Awaiting completion",
          },
          {
            icon: CreditCard,
            label: "Platform fees",
            value: money(analytics?.marketplace?.platformFees),
            hint: `${money(analytics?.marketplace?.creatorEarnings)} to creators`,
          },
        ]}
        links={[
          { href: "/admin?tab=booking-payments", label: "Booking payments" },
          { href: "/admin?tab=payouts", label: "Credit payouts" },
        ]}
      />
    );
  }

  return <AnalyticsDashboard analytics={analytics} focus="overview" />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="-m-3 min-h-full bg-[#f4f6fb] p-3 md:-m-6 md:p-5">
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]"
              />
            ))}
          </div>
        </div>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}
