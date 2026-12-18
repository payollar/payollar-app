import { openai } from "@ai-sdk/openai";
import {
  consumeStream,
  convertToModelMessages,
  stepCountIs,
  streamText,
  tool,
} from "ai";
import { z } from "zod";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import {
  BASE_CHAT_SYSTEM_PROMPT,
  buildChatSystemAppendix,
} from "@/lib/payollar-ai-guide";
import {
  buildRateCardSnapshot,
  loadRateCardForAgency,
  validateEditActions,
} from "@/lib/rate-card-ai-edit";
import { mapOpenAiProviderError } from "@/lib/openai-errors";

export const maxDuration = 60;

const editActionSchema = z.object({
  type: z.enum([
    "rename_segment",
    "set_segment_options",
    "set_cell",
    "add_row",
  ]),
  sectionTitle: z.string().optional().nullable(),
  tableTitle: z.string().optional().nullable(),
  from: z.string().optional().nullable(),
  to: z.string().optional().nullable(),
  options: z.array(z.string()).optional().nullable(),
  segment: z.string().optional().nullable(),
  days: z.string().optional().nullable(),
  timeRange: z.string().optional().nullable(),
  rowId: z.string().optional().nullable(),
  columnName: z.string().optional().nullable(),
  value: z.union([z.string(), z.number()]).optional().nullable(),
  rates: z.record(z.string(), z.union([z.string(), z.number()])).optional().nullable(),
});

function buildRateCardEditTools({ rateCardId, agencyId }) {
  return {
    get_rate_card_snapshot: tool({
      description:
        "Load the current Smart rate card: sections, tables, segment options, and row values. Call this before proposing edits.",
      inputSchema: z.object({}),
      execute: async () => {
        const rateCard = await loadRateCardForAgency(rateCardId, agencyId);
        if (!rateCard) return { error: "Rate card not found" };
        return buildRateCardSnapshot(rateCard);
      },
    }),
    propose_rate_card_edits: tool({
      description: `Propose rate-card edits for the user to APPROVE. Does NOT save anything.
Use after get_rate_card_snapshot when the user asks you to change segments, prices, or rows.

Action types:
- rename_segment: { type, sectionTitle?, from, to }
- set_segment_options: { type, sectionTitle?, options: string[] }
- set_cell: { type, sectionTitle?, segment, days?, columnName, value } — columnName like "30 secs", "60 secs", "Rate"
- add_row: { type, sectionTitle?, segment, days?, timeRange?, rates?: { "30 secs": "1200" } }

days must be "Mon–Fri" or "Sat–Sun" when used.`,
      inputSchema: z.object({
        summary: z
          .string()
          .describe("Short human summary of what will change"),
        actions: z.array(editActionSchema).min(1),
      }),
      execute: async ({ summary, actions }) => {
        const rateCard = await loadRateCardForAgency(rateCardId, agencyId);
        if (!rateCard) {
          return { status: "error", error: "Rate card not found" };
        }
        const validated = validateEditActions(rateCard, actions);
        if (!validated.actions.length) {
          return {
            status: "error",
            error: validated.errors.join("; ") || "No valid actions",
            errors: validated.errors,
          };
        }
        return {
          status: "pending_approval",
          rateCardId,
          summary: summary || "Apply these rate card edits",
          lines: validated.lines,
          actions: validated.actions,
          warnings: validated.errors,
        };
      },
    }),
  };
}

export async function POST(req) {
  try {
    const body = await req.json();
    const messages = body.messages || [];
    const pagePath = body.pagePath || null;
    const pageId = body.pageId || null;
    const rateCardId = body.rateCardId || null;

    if (!process.env.OPENAI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "OPENAI_API_KEY is not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    let system =
      BASE_CHAT_SYSTEM_PROMPT + buildChatSystemAppendix(pageId, pagePath);

    let tools;
    let stopWhen = stepCountIs(1);

    const onRateCardEditor =
      pageId === "smart-rate-card" ||
      String(pagePath || "").includes("/smart-rate-card");

    if (onRateCardEditor && rateCardId) {
      const user = await checkUser();
      if (user?.role === "MEDIA_AGENCY") {
        const mediaAgency = await db.mediaAgency.findUnique({
          where: { userId: user.id },
          select: { id: true },
        });
        const owns = mediaAgency
          ? await db.rateCard.findFirst({
              where: { id: rateCardId, agencyId: mediaAgency.id },
              select: { id: true },
            })
          : null;

        if (mediaAgency && owns) {
          tools = buildRateCardEditTools({
            rateCardId,
            agencyId: mediaAgency.id,
          });
          stopWhen = stepCountIs(5);
          system += `

**EDIT MODE ENABLED** for rateCardId=${rateCardId}.
When the user asks you to change the rate card (rename segments, set prices, add rows, set segment lists):
1. Call get_rate_card_snapshot first if you need current values.
2. Call propose_rate_card_edits with concrete actions.
3. Tell the user a confirmation card will appear — they must click Apply for changes to save.
Never claim edits are already saved. Never invent section titles — use snapshot titles.
For how-to questions with no edit request, just explain clicks (no tools needed).`;
        }
      }
    } else if (onRateCardEditor && !rateCardId) {
      system += `

**Note:** No rate card is selected yet. Tell the user to select a station with a rate card on the left, then ask you to make edits.`;
    }

    const prompt = convertToModelMessages(messages);
    const modelId = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";

    const result = streamText({
      model: openai(modelId),
      system,
      messages: prompt,
      tools,
      stopWhen,
      abortSignal: req.signal,
      // Lower temp on rate-card guide for precise clicks + tool use
      temperature: onRateCardEditor ? 0.2 : 0.4,
      maxTokens: 2200,
    });

    return result.toUIMessageStreamResponse({
      onFinish: async ({ isAborted }) => {
        if (isAborted) {
          console.log("[Chat] Request aborted");
        }
      },
      consumeSseStream: consumeStream,
    });
  } catch (error) {
    console.error("[Chat] Error:", error);
    const mapped = mapOpenAiProviderError(error);
    return new Response(JSON.stringify({ error: mapped.error }), {
      status: mapped.status || 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
