/** Server-safe parsing for media booking `notes` (JSON planner brief or plain text). */

export function parseBookingNotes(notes) {
  if (!notes) return { kind: "empty" };
  if (typeof notes === "object" && !Array.isArray(notes)) {
    return { kind: "object", data: notes };
  }
  if (typeof notes !== "string") {
    return { kind: "text", text: String(notes) };
  }
  const trimmed = notes.trim();
  if (!trimmed) return { kind: "empty" };
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { kind: "object", data: parsed };
      }
    } catch {
      // plain text
    }
  }
  return { kind: "text", text: trimmed };
}

export function isPlannerBrief(data) {
  if (!data || typeof data !== "object") return false;
  return (
    data.source === "media_planner_cart" ||
    data.source === "media_planner_cart_negotiate" ||
    data.source === "media_planner_cart_campaign_negotiate" ||
    Boolean(data.channel) ||
    Boolean(data.audienceLabels?.length) ||
    Boolean(data.adFormatLabel) ||
    (Array.isArray(data.flights) && data.flights.length > 0)
  );
}

function joinList(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  return value ? String(value) : "";
}

export function plannerBriefSummary(data) {
  if (!data) return null;
  const campaignTotal =
    data.listTotal != null ? data.listTotal : data.total != null ? data.total : null;
  const impressions = Number(data.estimatedImpressions ?? data.lineImpressions);
  const reach = Number(data.estimatedReach ?? data.lineReach ?? data.reach);
  return {
    brandName: data.brandName || data.campaignName || "",
    audience: joinList(data.audienceLabels),
    objectives: joinList(data.objectiveLabels),
    industry: joinList(data.industryLabels),
    channel: data.channel || null,
    adFormatLabel: data.adFormatLabel || null,
    dayCount: data.dayCount || null,
    impressions: Number.isFinite(impressions) && impressions > 0 ? impressions : null,
    reach: Number.isFinite(reach) && reach > 0 ? reach : null,
    subtotal: data.subtotal != null ? Number(data.subtotal) : null,
    vat: data.vat != null ? Number(data.vat) : null,
    nhilGetfund: data.nhilGetfund != null ? Number(data.nhilGetfund) : null,
    campaignTotal: campaignTotal != null ? Number(campaignTotal) : null,
    rateCardTitle: data.rateCardTitle || data.rateCardName || null,
    sectionTitle: data.sectionTitle || null,
  };
}

/** Compact impressions label, e.g. 3920000 -> "3.92M" */
export function formatCompactCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return n.toLocaleString("en-GH");
}

export function formatImpressions(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n.toLocaleString("en-GH");
}

export function daysBetween(start, end) {
  if (!start || !end) return null;
  const a = new Date(start);
  const b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  const diff = Math.round((b - a) / (24 * 60 * 60 * 1000));
  return diff >= 0 ? diff + 1 : null;
}