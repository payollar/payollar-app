"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { format } from "date-fns";
import { Building2, ExternalLink, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const PANEL =
  "rounded-[22px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]";

const STATUS_STYLES = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  DRAFT: "border-slate-200 bg-slate-50 text-slate-600",
  CLOSED: "border-amber-200 bg-amber-50 text-amber-700",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-700",
};

const ROLE_LABELS = {
  CLIENT: "Client",
  MEDIA_AGENCY: "Media agency",
  CREATOR: "Creator",
  ADMIN: "Admin",
};

function formatBudget(campaign) {
  const { budgetMin: min, budgetMax: max } = campaign;
  const fmt = (n) => `GH₵${Number(n).toLocaleString("en-GH", { maximumFractionDigits: 0 })}`;
  if (min != null && max != null) return min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`;
  if (max != null) return `Up to ${fmt(max)}`;
  if (min != null) return `From ${fmt(min)}`;
  return "—";
}

function safeDate(value, pattern = "MMM d, yyyy") {
  try {
    return format(new Date(value), pattern);
  } catch {
    return "—";
  }
}

function CreatorAvatar({ client }) {
  const label = (client?.name || client?.email || "U").charAt(0).toUpperCase();
  if (client?.imageUrl) {
    return (
      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
        <Image
          src={client.imageUrl}
          alt={client.name || "Campaign owner"}
          fill
          className="object-cover"
          sizes="36px"
          unoptimized={client.imageUrl.startsWith("http")}
        />
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white">
      {label}
    </div>
  );
}

function CreatedBy({ client }) {
  const company = client?.mediaAgency?.agencyName;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <CreatorAvatar client={client} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-950">
          {client?.name || "No name"}
        </p>
        {company ? (
          <p className="flex min-w-0 items-center gap-1 text-xs text-slate-600">
            <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
            <span className="truncate">{company}</span>
          </p>
        ) : null}
        <p className="truncate text-xs text-slate-500">{client?.email}</p>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        STATUS_STYLES[status] || STATUS_STYLES.DRAFT
      )}
    >
      {status}
    </Badge>
  );
}

function Applications({ counts }) {
  return (
    <div className="text-sm text-slate-700">
      <span className="font-semibold tabular-nums text-slate-950">{counts.total}</span>
      <span className="text-slate-400"> total</span>
      {counts.pending > 0 || counts.accepted > 0 ? (
        <p className="text-xs text-slate-500">
          {counts.pending} pending · {counts.accepted} accepted
        </p>
      ) : null}
    </div>
  );
}

export function CampaignsMonitor({ campaigns = [] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((campaign) => {
      if (status !== "ALL" && campaign.status !== status) return false;
      if (!q) return true;
      const haystack = [
        campaign.title,
        campaign.brand,
        campaign.client?.name,
        campaign.client?.email,
        campaign.client?.mediaAgency?.agencyName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [campaigns, search, status]);

  return (
    <section className={cn(PANEL, "mt-5 overflow-hidden")}>
      <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 md:px-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950">All campaigns</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Every campaign and the account that created it.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:min-w-[420px]">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search campaign, brand or creator"
              className="h-10 rounded-full border-slate-200 bg-white pl-10 text-sm"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-10 w-full rounded-full border-slate-200 bg-white text-sm sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All status</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="CLOSED">Closed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-950">No campaigns found</p>
          <p className="mt-1 text-sm text-slate-500">
            {campaigns.length === 0
              ? "Campaigns will appear here once someone creates one."
              : "Try a different search or status."}
          </p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3">Campaign</th>
                  <th className="px-4 py-3">Created by</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Applications</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-5 py-3 text-right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((campaign) => (
                  <tr
                    key={campaign.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80"
                  >
                    <td className="max-w-[240px] px-5 py-3.5">
                      <p className="truncate text-sm font-semibold text-slate-950">
                        {campaign.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {campaign.brand}
                        {campaign.category ? ` · ${campaign.category}` : ""}
                      </p>
                    </td>
                    <td className="max-w-[260px] px-4 py-3.5">
                      <CreatedBy client={campaign.client} />
                      <p className="mt-1 pl-[46px] text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        {ROLE_LABELS[campaign.client?.role] || campaign.client?.role}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={campaign.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-700">
                      {formatBudget(campaign)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Applications counts={campaign.applicationCounts} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-600">
                      {safeDate(campaign.deadline)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-600">
                      {safeDate(campaign.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/campaigns/${campaign.id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                      >
                        View
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 p-3 md:hidden">
            {filtered.map((campaign) => (
              <article
                key={campaign.id}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-950">
                      {campaign.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">{campaign.brand}</p>
                  </div>
                  <StatusBadge status={campaign.status} />
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    Created by · {ROLE_LABELS[campaign.client?.role] || campaign.client?.role}
                  </p>
                  <CreatedBy client={campaign.client} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>{formatBudget(campaign)}</span>
                  <span>{campaign.applicationCounts.total} applications</span>
                  <span>Due {safeDate(campaign.deadline, "MMM d")}</span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
