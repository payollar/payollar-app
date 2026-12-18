/**
 * Domain knowledge for Ghana / West Africa TV & radio station rate cards.
 * Used to brief the AI importer and post-process drafts into Payollar sections.
 */

import { GHANA_TV_SEGMENT_ROWS } from "@/lib/rate-card-ghana-segments";

/** Typical Media General / Adom / UTV / Joy style product columns. */
export const GHANA_RATE_CARD_PRODUCTS = [
  {
    title: "TVC",
    aliases: [
      "spot advert",
      "spot advertising",
      "spot advertising rates",
      "spot rates",
      "tvc",
      "60 sec",
      "60secs",
      "television commercial",
    ],
    kind: "spot",
    hints: "Main grid: rows = Premium/M1–M4; columns = 60/45/30/15 seconds.",
  },
  {
    title: "LPM",
    aliases: ["lpm", "lpms", "live programme mention", "live program mention"],
    kind: "flat",
    hints: "Often one price per time class (same rows as spot grid).",
  },
  {
    title: "Crawlers",
    aliases: ["crawler", "crawlers", "scroll", "scrolls"],
    kind: "flat",
    hints: "Ticker / bottom crawl — usually flat rate per time class or daily.",
  },
  {
    title: "Squeeze Back",
    aliases: ["squeeze back", "squeezeback", "squeeze-backs", "squeeze backs"],
    kind: "flat",
  },
  {
    title: "Pop-ups",
    aliases: ["pop-up", "pop-ups", "popups", "popup"],
    kind: "flat",
  },
  {
    title: "Logo Display",
    aliases: ["logo display", "logo", "bug", "channel bug"],
    kind: "flat",
  },
  {
    title: "Pre-promos",
    aliases: ["pre-promo", "pre-promos", "prepromo", "promo sting"],
    kind: "flat",
  },
  {
    title: "Product Endorsement",
    aliases: ["product endorsement", "endorsement"],
    kind: "flat",
  },
  {
    title: "Open/Close Slides",
    aliases: [
      "open/close slides",
      "open close slides",
      "opening slides",
      "closing slides",
      "billboard slides",
    ],
    kind: "flat",
  },
  {
    title: "Product Placement",
    aliases: ["product placement", "in-programme placement"],
    kind: "flat",
    hints: "Often 30 mins / 1 hour prices — put duration in notes if two prices.",
  },
  {
    title: "Documentary – Commercial",
    aliases: [
      "documentary commercial",
      "documentary – commercial",
      "documentary-commercial",
      "sponsored documentary commercial",
    ],
    kind: "length",
    hints: "Minute bands: up to 5 / 5–10 / 10–15 / 15–30 mins.",
  },
  {
    title: "Documentary – Social",
    aliases: [
      "documentary social",
      "documentary – social",
      "documentary-social",
    ],
    kind: "length",
  },
  {
    title: "Announcement – Promo",
    aliases: ["promo announcement", "announcements promo", "promo announce"],
    kind: "flat",
  },
  {
    title: "Announcement – Social",
    aliases: ["social announcement", "announcements social"],
    kind: "flat",
  },
  {
    title: "Funeral Announcement",
    aliases: [
      "funeral",
      "funeral announcement",
      "funeral announcements",
      "obituary",
    ],
    kind: "flat",
  },
  {
    title: "News Coverage",
    aliases: ["news coverage", "news package", "sponsored news"],
    kind: "flat",
  },
  {
    title: "Music Video",
    aliases: ["music video", "music videos", "mv airplay"],
    kind: "package",
  },
  {
    title: "Preaching / Airtime Sale",
    aliases: [
      "preaching",
      "preaching belt",
      "airtime sale",
      "paid airtime",
      "church airtime",
    ],
    kind: "package",
  },
];

export const GHANA_DAYPART_GUIDE = `
GHANA TV TIME CLASSES (Media General–style cards — Adom TV, UTV, etc.):
- Premium — top programmes (novelas, flagship talk/reality). Often listed by show name, not clock.
- M1 — peak shoulder (commonly ~6–10am and ~4–10pm Mon–Fri; weekends often noon–10pm).
- M2 — daytime / early morning shoulder (~10am–4pm and ~4–6am Mon–Fri).
- M3 — late night (~10pm–midnight).
- M4 — overnight (~midnight–4am).

ALWAYS use these labels when the paper shows Premium / M1 / M2 / M3 / M4.
NEVER rename them to Prime Time, Off-Peak, Daytime, or All Day.

Weekday vs weekend:
- Many cards print separate Mon–Fri and Sat–Sun clocks for the same M-class.
- Emit separate rows when clocks or prices differ. days must be "Mon–Fri" or "Sat–Sun".
`.trim();

export const GHANA_LAYOUT_GUIDE = `
HOW THESE PAPER CARDS ARE LAID OUT:
1) TOP: "Spot Advertising Rates" — a WIDE matrix.
   - Left columns: Time Class (Premium…M4), Time, Days, sometimes Programmes.
   - Then duration columns 60 / 45 / 30 / 15 sec → ONE Payollar section titled "TVC" (kind spot).
   - Then product columns LPMS, Crawlers, Squeeze Back, Pop-ups, Logo… → EACH becomes its own section (usually kind flat, rates.rate).
2) MIDDLE/BOTTOM: Documentary (Commercial vs Social), Announcements (Promo / Social / Funeral),
   Music video packages, preaching/airtime sale, news coverage — separate tables → separate sections.
3) Currency is almost always GHS (₵). Strip commas: 2,900.90 → 2900.9.
4) Commercial vs Social are DIFFERENT price lists — never copy one onto the other.
`.trim();

/** Compact few-shot so the model sees the exact JSON field names. */
export const RATE_CARD_AI_FEW_SHOT = {
  stationName: "Example TV",
  currency: "GHS",
  detectedLayout: "ghana_m_classes",
  segments: ["Premium", "M1", "M2", "M3", "M4"],
  sections: [
    {
      title: "TVC",
      kind: "spot",
      confidence: 0.9,
      rows: [
        {
          segment: "Premium",
          days: "Mon–Fri",
          timeRange: "",
          programs: "Flagship novelas",
          notes: null,
          rates: { sec60: 2900.9, sec45: 2200, sec30: 1600, sec15: 900 },
        },
        {
          segment: "M1",
          days: "Mon–Fri",
          timeRange: "6:00am – 10:00am",
          programs: null,
          notes: null,
          rates: { sec60: 2100, sec45: 1600, sec30: 1200, sec15: 700 },
        },
      ],
    },
    {
      title: "LPM",
      kind: "flat",
      confidence: 0.85,
      rows: [
        {
          segment: "Premium",
          days: "Mon–Fri",
          timeRange: "",
          programs: null,
          notes: null,
          rates: { rate: 800 },
        },
      ],
    },
    {
      title: "Funeral Announcement",
      kind: "flat",
      confidence: 0.8,
      rows: [
        {
          segment: "Standard",
          days: "Mon–Fri",
          timeRange: "",
          programs: null,
          notes: null,
          rates: { rate: 450 },
        },
      ],
    },
  ],
};

export function buildRateCardAiSystemPrompt() {
  const productLines = GHANA_RATE_CARD_PRODUCTS.map(
    (p) =>
      `- ${p.title} (kind ${p.kind})${p.hints ? ` — ${p.hints}` : ""} · aliases: ${p.aliases.slice(0, 4).join(", ")}`
  ).join("\n");

  return `You are Payollar’s station rate-card digitizer. You specialize in Ghana and West Africa TV/radio cards (Media General, Adom TV, UTV, Joy, radio sister stations, etc.).

${GHANA_LAYOUT_GUIDE}

${GHANA_DAYPART_GUIDE}

KNOWN PRODUCTS (map paper headers to these titles when they match):
${productLines}

CRITICAL RULES:
1. NEVER invent prices — only amounts clearly visible on the document.
2. NEVER invent dayparts — keep Premium/M1/M2/M3/M4 when printed.
3. NEVER invent Commercial vs Social prices; if blurry, omit that cell.
4. ONE section per sellable product. Transpose wide grids: each product COLUMN → its own section.
5. Main 60/45/30/15 grid → title "TVC", kind "spot", fields rates.sec60/sec45/sec30/sec15.
6. Single-price product columns → kind "flat", rates.rate (repeat per time-class row when the paper prices by class).
7. Documentary minute bands → kind "length", rates.min5/min10/min15/min30.
8. Named packages (music video month, preaching belt) → kind "package", rates.rate.
9. days = "Mon–Fri" or "Sat–Sun" only.
10. Always return at least one section when any prices are visible.
11. confidence 0–1 by readability.
12. COMPLETENESS: read EVERY priced cell in the main matrix. For each Premium/M1/M2/M3/M4 × Mon–Fri/Sat–Sun row that has prices, emit the row with ALL readable duration columns (sec60/45/30/15). Do not stop after Premium alone.
13. PRODUCT COLUMNS: after the duration grid, every other priced column (LPM, Crawlers, Squeeze Back, Pop-ups, Logo, Pre-promos, Endorsement, Slides, Placement…) becomes its OWN section with the same time-class rows and rates.rate.
14. EXTRA TABLES: Documentaries, Announcements, Funeral, Music Video, Preaching — extract as separate sections when printed.
15. Strip thousand separators carefully (2,900.90 → 2900.9). Keep decimals.

Example of the expected JSON shape (illustrative numbers — replace with real figures from the document):
${JSON.stringify(RATE_CARD_AI_FEW_SHOT, null, 2)}`;
}

export function buildSpotEnrichPrompt() {
  return `Second pass — Ghana spot grid specialist. Goal: a card buyers can publish with minimal edits.

Re-read the Spot Advertising Rates matrix and nearby product columns.
${GHANA_DAYPART_GUIDE}

Requirements:
1. "TVC" section (kind spot) with Premium + M1 + M2 + M3 + M4. Emit BOTH Mon–Fri and Sat–Sun rows when the paper shows separate weekend clocks or prices.
2. Fill rates.sec15/sec30/sec45/sec60 for every readable cell — do not leave a row with only one duration if the paper shows a full 60/45/30/15 row.
3. Separate flat sections for EVERY other priced column (LPM/LPMS, Crawlers, Squeeze Back, Pop-ups, Logo Display, Pre-promos, Product Endorsement, Open/Close Slides, Product Placement…).
4. Include Documentary / Announcement / Funeral / Music / Preaching tables if visible.
5. Never use Prime Time / Off-Peak / All Day.
6. Do not invent prices. Never return an empty sections array if numbers are visible.
7. Prefer completeness over brevity — missing a printed LPM or M3 row forces the agency to re-type.`;
}

/** Third pass: fill gaps only — no invented money. */
export function buildCompletenessRepairPrompt(gaps = []) {
  const gapLines = (gaps || []).slice(0, 16).map((g) => `- ${g}`).join("\n");
  return `Repair pass — fill ONLY missing pieces that are clearly printed.

Prior draft is incomplete. Known gaps:
${gapLines || "- Spot grid or product columns look incomplete"}

${GHANA_DAYPART_GUIDE}

Rules:
1. Return a FULL draft JSON (same schema) that includes prior good rows PLUS newly recovered cells/sections.
2. Only add prices / rows / sections you can read on the document. Never invent.
3. For TVC, prefer complete Premium–M4 × Mon–Fri/Sat–Sun coverage when those labels/prices appear.
4. For product columns still missing as sections, add them with rates.rate per time class.
5. Keep canonical titles (TVC, LPM, Crawlers, …).`;
}

export function buildInventoryPrompt() {
  return `You inventory Ghana TV/radio rate cards before digitizing prices.

List every sellable product/table you can see and whether the card uses Premium/M1–M4.
Do NOT extract full price grids yet — only an inventory.

Return JSON:
{
  "stationName": string|null,
  "detectedLayout": "ghana_m_classes"|"generic"|"unknown",
  "hasSpotDurationGrid": boolean,
  "products": [{ "title": string, "kind": "spot"|"flat"|"length"|"package", "notes": string|null }],
  "segmentLabelsSeen": string[],
  "pagesOrRegions": string[]
}`;
}

export const rateCardInventorySchemaShape = {
  stationName: null,
  detectedLayout: "unknown",
  hasSpotDurationGrid: false,
  products: [],
  segmentLabelsSeen: [],
  pagesOrRegions: [],
};

/** Resolve a free-text header to a canonical product. */
export function matchGhanaProduct(rawTitle) {
  const key = String(rawTitle || "")
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ");
  if (!key) return null;

  for (const product of GHANA_RATE_CARD_PRODUCTS) {
    if (product.title.toLowerCase() === key) return product;
    for (const alias of product.aliases) {
      if (key === alias) return product;
      if (alias.length >= 3 && key.includes(alias)) return product;
    }
  }
  return null;
}

export function ghanaTimeLookup() {
  const map = new Map();
  for (const row of GHANA_TV_SEGMENT_ROWS) {
    const key = `${row.segment}||${row.days}`;
    const list = map.get(key) || [];
    list.push({
      timeRange: row.timeRange || "",
      programs: row.programs || "",
    });
    map.set(key, list);
  }
  return map;
}
