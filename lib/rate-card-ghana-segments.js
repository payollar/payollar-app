/**
 * Optional Ghana TV daypart pack (Premium + M1–M4).
 * Not the default seed — stations opt in when their card uses these codes.
 */

import { defaultTimeRangeForSegment } from "@/lib/rate-card-time-range";

export const GHANA_TV_SEGMENT_OPTIONS = [
  "Premium",
  "M1",
  "M2",
  "M3",
  "M4",
];

/**
 * Seed rows aligned with common Ghana TV cards (Mon–Fri / Sat–Sun).
 * Agencies edit time ranges / programs after applying.
 */
export const GHANA_TV_SEGMENT_ROWS = [
  {
    segment: "Premium",
    days: "Mon–Fri",
    timeRange: "",
    programs: "All Twi novelas; Adom Kasee; Reality shows",
  },
  {
    segment: "Premium",
    days: "Sat–Sun",
    timeRange: "",
    programs: "All Twi novelas; Adom Kasee; Reality shows",
  },
  {
    segment: "M1",
    days: "Mon–Fri",
    timeRange: "6:00am – 10:00am",
    programs: "",
  },
  {
    segment: "M1",
    days: "Mon–Fri",
    timeRange: "4:00pm – 10:00pm",
    programs: "",
  },
  {
    segment: "M1",
    days: "Sat–Sun",
    timeRange: "12:00noon – 10:00pm",
    programs: "",
  },
  {
    segment: "M2",
    days: "Mon–Fri",
    timeRange: "10:00am – 4:00pm",
    programs: "",
  },
  {
    segment: "M2",
    days: "Mon–Fri",
    timeRange: "4:00am – 6:00am",
    programs: "",
  },
  {
    segment: "M2",
    days: "Sat–Sun",
    timeRange: "4:00am – 12:00pm",
    programs: "",
  },
  {
    segment: "M3",
    days: "Mon–Fri",
    timeRange: "10:00pm – 12:00am",
    programs: "",
  },
  {
    segment: "M3",
    days: "Sat–Sun",
    timeRange: "10:00pm – 12:00am",
    programs: "",
  },
  {
    segment: "M4",
    days: "Mon–Fri",
    timeRange: "12:00am – 4:00am",
    programs: "",
  },
  {
    segment: "M4",
    days: "Sat–Sun",
    timeRange: "12:00am – 4:00am",
    programs: "",
  },
];

/** Compact seed: one row per segment × day band (uses default clocks). */
export function ghanaTvCompactRows() {
  const days = ["Mon–Fri", "Sat–Sun"];
  return GHANA_TV_SEGMENT_OPTIONS.flatMap((segment) =>
    days.map((band) => ({
      segment,
      days: band,
      timeRange: defaultTimeRangeForSegment(segment) || "",
      programs: segment === "Premium" ? "Premium programming" : "",
    }))
  );
}
