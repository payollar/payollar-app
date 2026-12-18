/**
 * Page-aware Payollar AI contexts.
 * On Smart rate card, the AI is a detailed UI guide for editing rates.
 */

/** Exact UI how-tos for the Smart rate card editor — keep in sync with the product. */
export const SMART_RATE_CARD_UI_HOWTO = `
## Screen layout
- LEFT: **Stations** list. Click a station to open its rate card. Pencil icon = edit station name / location / rate card title (popup).
- RIGHT: Rate card workspace — Draft/Published + Publish / Preview / Delete, then **Import with AI**, then **Spot formats** / other Ad Type chips, then each **Ad Type section** with its rates table.

## Edit time segments (dayparts) — e.g. rename Prime → Premium, add M1–M4
1. Open the rates table for that ad type (e.g. TVC).
2. In the table header, find the **Time Class / Segment** column.
3. Click the **⋯ (three dots)** next to that column name (often labeled “Edit segment names”).
4. Choose **Edit segments…**
5. In the **Edit segments** popup: rename existing names, add new ones (Premium, M1, M2, M3, M4, Morning, Drive…), remove unused ones, then save.
6. In each row, open the segment dropdown (pill) and pick the correct segment.

## Change a row’s segment or days without opening column settings
- Click the **segment pill** in the row → pick another segment from the dropdown.
- Click the **Days** pill (Mon–Fri / Sat–Sun) → switch day band.

## Edit time range
- Click the **Time range** cell (clock icon). A small time panel opens — set the start/end (or clear), then close/save from that panel.

## Enter or change prices
- Click any rate cell (**60 secs**, **45 secs**, **30 secs**, **15 secs**, or **Rate** / minute columns on flat/length tables).
- Type the amount (GHS). Tab or click away to save. Empty cells show as “—”.

## Add another priced row (new segment × day band)
- Scroll to the bottom of the table → **Add rate row**.
- Set Segment, Days, Time range, then fill prices.

## Delete a single row
- On the row’s right side, open **⋯** → delete/remove that row (confirm if asked).

## Edit other columns (Days labels, currency columns, etc.)
- Hover the column header → **⋯** → **Edit Column** (or **Edit day bands** for Days).
- Table toolbar **⋯** (top right near Delete Table) → **Add column** if you need a new field.

## Expand the table for easier editing
- Use the **expand** control in the table toolbar (top left area) for a larger full-view editor. Esc exits.

## Add an Ad Type section (TVC, LPM, Custom…)
1. In **Spot formats** (or other product chips), click **TVC**, **LPM**, etc.
2. Or use **Custom**: enter a name, pick kind (spot / flat / length / package), add.
3. Each section gets its own rates table.

## Rename or delete a whole Ad Type section
- On the section header, use the edit (pencil) / delete controls for that section title. Deleting a section removes its tables and rates.

## Import from a paper/PDF rate card
1. Find **Import with AI** above the formats list.
2. Upload a **clear, upright** photo or PDF of the main rate table (avoid blur / cropped edges).
3. Wait for **Draft ready** → expand each format and check sample prices.
4. **Apply to rate card** — matching format names (e.g. TVC) are **updated**; new names are added. Use “Wipe all formats first” only if you want a clean slate.
5. Open each section and verify every price before **Publish**.
6. If something is wrong, ask Payollar Guide to fix a cell/segment (propose → Apply), or re-run Import.

## Station / rate card title details
- Left panel: hover/select station → **pencil** → popup to edit rate card title, pricing note, station name, location, reach, demographics.

## Publish
- Top actions: **Publish** (or Unpublish). Keep **Draft** while editing. **Preview** opens the buyer-facing card. Red trash deletes the rate card.

## Currency
- Table toolbar has a **Currency** control (often GHS) for how money columns display.
`.trim();

export const SMART_RATE_CARD_GUIDE = {
  title: "Smart rate card",
  summary: "Edit TV/radio rates by ad type, segment, day band, and spot length.",
  overview:
    "Your job on this page is to build accurate sellable rates: stations → Ad Type sections → segment/day rows → prices → publish. Focus on precise clicks in the rates tables.",
  steps: [
    "Select or create the station (left panel)",
    "Add Ad Type sections you sell (TVC, LPM, Custom…)",
    "Edit segments via ⋯ on Time Class / Segment → Edit segments…",
    "Set Days + Time range on each row",
    "Click cells to fill 60/45/30/15s (or flat/length rates)",
    "Use Add rate row for more segment × day lines",
    "Optional: Import with AI, then verify every price",
    "Publish when the card is ready",
  ],
  tips: [
    {
      title: "Segments live in the column ⋯ menu",
      body: "To rename Prime or add Premium/M1–M4: header of Time Class / Segment → ⋯ → Edit segments… — not the left Stations panel.",
    },
    {
      title: "Rows are editable cells",
      body: "Click segment pills, Days pills, time range, and price cells directly. Add rate row creates a new line.",
    },
    {
      title: "AI import still needs a human check",
      body: "Apply then open each section and confirm prices/segments match the paper card before Publish.",
    },
  ],
  fullGuideHref: "/media-agency/get-started#guide-smart-rate-card",
};

const DEFAULT_QUICK = [
  "How do I book media services?",
  "What's the best media mix for my campaign?",
  "How do I find and hire creators?",
  "What types of creators are available?",
  "How do I create a rate card?",
  "How do creators get paid?",
  "What payment methods do you accept?",
  "How do I apply to become a creator?",
];

const SMART_RATE_CARD_QUICK = [
  "Rename Prime to Premium on TVC for me",
  "Set M1 Mon–Fri 30 secs to 1200 on TVC",
  "Add Premium, M1, M2, M3, M4 as segments on TVC",
  "How do I edit time segments with the ⋯ menu?",
  "Walk me through Import with AI, then how I verify prices",
  "Check my card and suggest the next useful edit",
];

const MEDIA_AGENCY_QUICK = [
  "Where do I edit Smart rate cards?",
  "How do I open a station’s rates to edit segments and prices?",
  "How do booking requests and negotiations work?",
  "What's the difference between Smart rate card and Custom packages?",
  "Where is the full get-started guide?",
];

/**
 * @param {string | null | undefined} pathname
 */
export function getChatContextForPath(pathname) {
  const path = String(pathname || "");

  if (path.startsWith("/media-agency/smart-rate-card")) {
    return {
      pageId: "smart-rate-card",
      mode: "guide",
      headerSubtitle: "Your rate card coach",
      badge: "Guide",
      eyebrow: "Edit faster with clear clicks",
      greeting: "How can I help you",
      greetingAccent: "today?",
      welcome:
        "Ask how to edit — or tell me what to change. Edits only apply after you approve.",
      placeholder: "Ask Payollar Guide anything…",
      quickQuestions: SMART_RATE_CARD_QUICK,
      suggestionChips: [
        {
          id: "how",
          label: "Show me how",
          icon: "compass",
          prompt:
            "Show me exactly how to edit time segments (⋯ on Time Class / Segment → Edit segments…) and how to change a price cell.",
        },
        {
          id: "edit",
          label: "Edit for me",
          icon: "sparkles",
          needsRateCard: true,
          prompt:
            "Look at my rate card snapshot and propose one useful edit I can approve (rename a bad segment or fill an empty price if obvious from context).",
          fallbackPrompt:
            "I want you to edit for me — remind me to select a station first.",
        },
        {
          id: "segments",
          label: "Fix segments",
          icon: "list",
          prompt: "Rename Prime to Premium on the TVC table",
        },
        {
          id: "review",
          label: "Suggest a fix",
          icon: "chart",
          prompt: "Check my card and suggest one fix",
        },
      ],
      guideSteps: SMART_RATE_CARD_GUIDE.steps,
      guideHref: SMART_RATE_CARD_GUIDE.fullGuideHref,
    };
  }

  if (path.startsWith("/media-agency/get-started")) {
    return {
      pageId: "media-agency-guide",
      mode: "guide",
      headerSubtitle: "Your agency setup coach",
      badge: "Guide",
      eyebrow: "Get set up with confidence",
      greeting: "How can I help you",
      greetingAccent: "today?",
      welcome:
        "I can walk setup steps. For click-level rate editing, open Smart rate cards.",
      placeholder: "Ask about a setup step…",
      quickQuestions: MEDIA_AGENCY_QUICK,
      suggestionChips: [
        {
          id: "smart",
          label: "Smart rate cards",
          icon: "compass",
          prompt: "Where do I edit Smart rate cards?",
        },
        {
          id: "packages",
          label: "Custom packages",
          icon: "list",
          prompt:
            "What's the difference between Smart rate card and Custom packages?",
        },
        {
          id: "bookings",
          label: "Bookings & deals",
          icon: "chart",
          prompt: "How do booking requests and negotiations work?",
        },
        {
          id: "guide",
          label: "Full guide",
          icon: "book",
          prompt: "Where is the full get-started guide?",
        },
      ],
      guideSteps: null,
      guideHref: "/media-agency/get-started",
    };
  }

  if (path.startsWith("/media-agency")) {
    return {
      pageId: "media-agency",
      mode: "guide",
      headerSubtitle: "Your media agency coach",
      badge: "Guide",
      eyebrow: "Point me to the right tool",
      greeting: "How can I help you",
      greetingAccent: "today?",
      welcome:
        "I can route you to the right page. Open Smart rate cards for hands-on editing help.",
      placeholder: "Ask about rate cards or where to go…",
      quickQuestions: MEDIA_AGENCY_QUICK,
      suggestionChips: [
        {
          id: "smart",
          label: "Open Smart rates",
          icon: "compass",
          prompt: "Where do I edit Smart rate cards?",
        },
        {
          id: "station",
          label: "Edit a station",
          icon: "list",
          prompt:
            "How do I open a station’s rates to edit segments and prices?",
        },
        {
          id: "packages",
          label: "Packages vs rates",
          icon: "chart",
          prompt:
            "What's the difference between Smart rate card and Custom packages?",
        },
        {
          id: "guide",
          label: "Get started",
          icon: "book",
          prompt: "Where is the full get-started guide?",
        },
      ],
      guideSteps: null,
      guideHref: "/media-agency/get-started",
    };
  }

  return {
    pageId: "default",
    mode: "chat",
    headerSubtitle: "Your media assistant",
    badge: "AI",
    eyebrow: "Media, campaigns & creators",
    greeting: "How can I help you",
    greetingAccent: "today?",
    welcomeTitle: null,
    welcome:
      "Ask about media buying, campaigns, creators, or how Payollar works.",
    placeholder: "Ask Payollar AI anything…",
    quickQuestions: DEFAULT_QUICK,
    suggestionChips: [
      {
        id: "book",
        label: "Book media",
        icon: "compass",
        prompt: "How do I book media services?",
      },
      {
        id: "mix",
        label: "Media mix tips",
        icon: "chart",
        prompt: "What's the best media mix for my campaign?",
      },
      {
        id: "creators",
        label: "Find creators",
        icon: "sparkles",
        prompt: "How do I find and hire creators?",
      },
      {
        id: "rates",
        label: "Rate cards",
        icon: "list",
        prompt: "How do I create a rate card?",
      },
    ],
    guideSteps: null,
    guideHref: null,
  };
}

/**
 * Extra system instructions for /api/chat based on pageId.
 * @param {string | null | undefined} pageId
 * @param {string | null | undefined} pagePath
 */
export function buildChatSystemAppendix(pageId, pagePath) {
  if (
    pageId === "smart-rate-card" ||
    String(pagePath || "").includes("/smart-rate-card")
  ) {
    const steps = SMART_RATE_CARD_GUIDE.steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n");

    return `

**CURRENT PAGE: Smart rate card editor**
You are a DETAILED PRODUCT GUIDE for editing rate cards. Your ONLY focus here is helping the agency team click the right controls to build/edit rates for a station client.

**How you answer:**
- If they ask you to *do* a change (“rename Prime to Premium”, “set 30s to 1200”, “add M1–M4”), use tools: get_rate_card_snapshot → propose_rate_card_edits. A confirmation card appears; they must Apply.
- If they ask *how* to do it themselves, lead with exact clicks: “Click X → then Y → then Z”.
- If they ask what to do next / review the card, call get_rate_card_snapshot, summarize what’s missing (empty cells, Western dayparts vs Premium/M1–M4, no TVC), then offer one concrete propose_rate_card_edits action.
- After Import with AI: remind them matching formats were updated; help verify prices or fix a wrong cell via propose tools.
- Use real UI labels: **Time Class / Segment**, **⋯**, **Edit segments…**, **Days**, **Time range**, **Add rate row**, **Import with AI**, **Publish**.
- Prefer short numbered steps (max ~6). Do NOT invent UI or GHS prices. Stay on rate-card editing.
- Never say edits are saved until the user confirms they clicked Apply.
- If no station/rate card is selected, tell them to pick one on the left first.

**Canonical UI map (source of truth):**
${SMART_RATE_CARD_UI_HOWTO}

**Typical setup order:**
${steps}

**Common Q → A patterns:**
- Edit/rename segments → Time Class / Segment column header **⋯** → **Edit segments…**
- Change one row’s daypart → click the segment pill on that row
- Change Mon–Fri/Sat–Sun → click Days pill
- Edit clock → click Time range cell
- Enter money → click rate cells
- More rows → **Add rate row**
- New format → Spot formats chips / Custom
- Paper card → Import with AI → review → Apply → verify → Publish
`;
  }

  if (
    pageId === "media-agency" ||
    pageId === "media-agency-guide" ||
    String(pagePath || "").startsWith("/media-agency")
  ) {
    return `

**CURRENT AREA: Media agency dashboard**
Point staff to **Smart rate cards** for detailed editing help (segments via column ⋯, cells, Ad Types, publish). Summarize navigation; for click-level rate editing, tell them to open /media-agency/smart-rate-card and ask there.
Also: Settings, Custom packages, terms, requests, negotiations, get-started guide at /media-agency/get-started.`;
  }

  return "";
}

export const BASE_CHAT_SYSTEM_PROMPT = `You are Payollar AI for Payollar (Ghana media marketplace).

When the user is editing Smart rate cards, you are a precise UI coach: exact button names, menus, and order of clicks so a teammate can edit rates without the product owner.

**Style:**
- Detailed, practical, click-by-click
- Numbered steps; scannable
- Never invent UI or prices
- Stay on the user’s task (especially rate-card editing when on that page)

Always be helpful and accurate.`;
