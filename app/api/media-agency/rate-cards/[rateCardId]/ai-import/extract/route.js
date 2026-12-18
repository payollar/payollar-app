import { NextResponse } from "next/server";
import { openai } from "@ai-sdk/openai";
import { generateObject, generateText, NoObjectGeneratedError } from "ai";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import { matchGhanaProduct } from "@/lib/rate-card-ai-domain";
import {
  RATE_CARD_AI_SYSTEM_PROMPT,
  RATE_CARD_AI_SPOT_ENRICH_PROMPT,
  buildCompletenessRepairPrompt,
  draftNeedsSpotEnrichment,
  mergeRateCardAiDrafts,
  refineRateCardAiDraft,
  rateCardAiDraftSchema,
  scoreDraftCompleteness,
  summarizeDraft,
} from "@/lib/rate-card-ai-import";
import { mapOpenAiProviderError } from "@/lib/openai-errors";

export const maxDuration = 120;

function isImageType(type = "", name = "") {
  const t = String(type || "").toLowerCase();
  const n = String(name || "").toLowerCase();
  return (
    t.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|heic)$/i.test(n)
  );
}

function isPdfType(type = "", name = "") {
  const t = String(type || "").toLowerCase();
  const n = String(name || "").toLowerCase();
  return t === "application/pdf" || n.endsWith(".pdf");
}

function fileUrl(file) {
  return file?.ufsUrl || file?.url || null;
}

function mapAiProviderError(error) {
  const mapped = mapOpenAiProviderError(error);
  if (mapped.kind === "openai_unknown") {
    return {
      status: mapped.status,
      error: mapped.error || "Failed to extract rate card",
    };
  }
  return { status: mapped.status, error: mapped.error };
}

async function loadPdfBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to download PDF");
  return Buffer.from(await res.arrayBuffer());
}

/**
 * One PDFParse session for text + tables + optional page shots.
 * Skips screenshots when text is rich enough (big win for speed/cost).
 */
async function analyzePdf(buf, { name, maxPages = 2 }) {
  const result = { textChunk: "", tableChunk: "", pageImages: [] };
  try {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buf });
    try {
      const tablesPromise =
        typeof parser.getTable === "function"
          ? parser.getTable().catch(() => null)
          : Promise.resolve(null);
      const [parsed, tables] = await Promise.all([
        parser.getText(),
        tablesPromise,
      ]);

      const text = String(parsed?.text || "").slice(0, 20000);
      if (text.length > 40) {
        result.textChunk = `PDF text (${name}):\n${text}`;
      }

      if (tables) {
        const pages = Array.isArray(tables?.pages) ? tables.pages : [];
        const lines = [];
        for (const page of pages.slice(0, maxPages)) {
          const pageTables = Array.isArray(page?.tables) ? page.tables : [];
          for (const table of pageTables) {
            const rows = Array.isArray(table) ? table : table?.rows || [];
            for (const row of rows) {
              const cells = Array.isArray(row) ? row : [];
              const line = cells
                .map((c) => String(c ?? "").trim())
                .filter(Boolean)
                .join(" | ");
              if (line) lines.push(line);
            }
            lines.push("---");
          }
        }
        const tableText = lines.join("\n").slice(0, 16000);
        if (tableText.length > 40) {
          result.tableChunk = `PDF tables (${name}):\n${tableText}`;
        }
      }

      // Vision only for scan-like PDFs (little extractable text)
      const textLen = text.length;
      if (textLen < 500) {
        try {
          const shot = await parser.getScreenshot?.({
            first: 1,
            last: maxPages,
            imageDataUrl: true,
            scale: 1.25,
          });
          const pages = Array.isArray(shot?.pages) ? shot.pages : [];
          result.pageImages = pages
            .map((p) => p?.dataUrl || p?.imageDataUrl || null)
            .filter(Boolean)
            .slice(0, maxPages);
        } catch (err) {
          console.warn("PDF screenshot failed:", err?.message || err);
        }
      }
    } finally {
      await parser.destroy?.();
    }
  } catch (err) {
    console.warn("PDF analyze failed:", err?.message || err);
  }
  return result;
}

function mediaParts({ imageUrls, pageImages, pdfTexts }) {
  const parts = [];
  for (const url of imageUrls.slice(0, 3)) {
    parts.push({ type: "image", image: url });
  }
  for (const dataUrl of pageImages.slice(0, 2)) {
    parts.push({ type: "image", image: dataUrl });
  }
  if (pdfTexts.length) {
    parts.push({
      type: "text",
      text: `Extracted PDF text / tables (may be incomplete for scans):\n\n${pdfTexts.join(
        "\n\n---\n\n"
      )}`,
    });
  }
  return parts;
}

function buildExtractContent({ rateCard, imageUrls, pdfTexts, pageImages }) {
  return [
    {
      type: "text",
      text: `Digitize this station rate card completely — the agency should not need to re-type prices.

Listing type: ${rateCard.listingType || "TV"}.
Rate card title: ${rateCard.title || "Untitled"}.

Extract EVERY priced product/table:
- Spot duration grid → section "TVC" (kind spot) with rates.sec60/sec45/sec30/sec15 for Premium + M1–M4, Mon–Fri and Sat–Sun when shown.
- Other product columns (LPM, Crawlers, Squeeze Back, Pop-ups, Logo, Pre-promos, Placement…) → each its own flat section with rates.rate.
- Documentaries / Announcements / Funeral / Music / Preaching → separate sections.

Use printed Premium/M1–M4 labels. Never invent prices. Never return empty sections if prices are visible.
Read every cell in the main matrix — incomplete TVC or missing product columns forces manual re-entry.`,
    },
    ...mediaParts({ imageUrls, pageImages, pdfTexts }),
  ];
}

function extractJsonObject(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function generateWithSchema(model, { schema, system, content }) {
  try {
    const result = await generateObject({
      model,
      schema,
      system,
      messages: [{ role: "user", content }],
      temperature: 0,
    });
    return result.object;
  } catch (err) {
    const mapped = mapAiProviderError(err);
    if (mapped.status === 402 || mapped.status === 429 || mapped.status === 401) {
      const e = new Error(mapped.error);
      e.status = mapped.status;
      throw e;
    }

    const schemaFail =
      NoObjectGeneratedError.isInstance?.(err) ||
      /did not match schema|no object generated/i.test(
        String(err?.message || "")
      );
    if (!schemaFail) throw err;

    console.warn(
      "generateObject schema miss — JSON text fallback:",
      err?.message || err
    );

    const textResult = await generateText({
      model,
      system: `${system}\n\nReturn ONLY valid JSON for the requested schema. No markdown.`,
      messages: [{ role: "user", content }],
      temperature: 0,
    });
    const parsed = extractJsonObject(textResult.text);
    if (!parsed) {
      throw new Error(err?.message || "AI returned no structured output");
    }
    return parsed;
  }
}

async function generateDraftObject(model, system, content) {
  return generateWithSchema(model, {
    schema: rateCardAiDraftSchema,
    system,
    content,
  });
}

/** Run enrich/repair when the draft is not publish-ready enough. */
function draftLooksThin(draft) {
  if (!draft?.sections?.length) return true;
  return draftNeedsSpotEnrichment(draft);
}

function mediaForFollowUp(media) {
  return [
    ...media.filter((p) => p.type === "image"),
    ...media.filter(
      (p) =>
        p.type === "text" && String(p.text || "").startsWith("Extracted PDF")
    ),
  ];
}

/**
 * POST { files: [{ url, ufsUrl?, type?, name? }] }
 * Fast path: 1 digitize pass (+ optional enrich/recovery only when thin).
 */
export async function POST(request, { params }) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "OPENAI_API_KEY is not configured" },
        { status: 500 }
      );
    }

    const { rateCardId } = await params;
    const user = await checkUser();
    if (!user || user.role !== "MEDIA_AGENCY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const mediaAgency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!mediaAgency) {
      return NextResponse.json(
        { error: "Media agency not found" },
        { status: 404 }
      );
    }

    const rateCard = await db.rateCard.findFirst({
      where: { id: rateCardId, agencyId: mediaAgency.id },
      select: { id: true, listingType: true, title: true },
    });
    if (!rateCard) {
      return NextResponse.json(
        { error: "Rate card not found" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const files = Array.isArray(body?.files) ? body.files : [];
    if (!files.length) {
      return NextResponse.json(
        { error: "Upload at least one image or PDF of the rate card" },
        { status: 400 }
      );
    }

    const imageUrls = [];
    const pdfTexts = [];
    const pageImages = [];

    for (const file of files.slice(0, 3)) {
      const url = fileUrl(file);
      if (!url) continue;
      const name = file.name || url;
      if (isImageType(file.type, name)) {
        imageUrls.push(url);
        continue;
      }
      if (!isPdfType(file.type, name)) continue;

      try {
        const buf = await loadPdfBuffer(url);
        const analyzed = await analyzePdf(buf, { name, maxPages: 3 });
        if (analyzed.textChunk) pdfTexts.push(analyzed.textChunk);
        if (analyzed.tableChunk) pdfTexts.push(analyzed.tableChunk);
        pageImages.push(...analyzed.pageImages);
      } catch (err) {
        console.warn("PDF parse failed:", err?.message || err);
      }
    }

    const media = mediaParts({ imageUrls, pageImages, pdfTexts });
    if (!media.length) {
      return NextResponse.json(
        {
          error:
            "Couldn’t read that file. Upload a clear photo/screenshot of the rate card (or a text PDF).",
        },
        { status: 400 }
      );
    }

    // mini is ~10–20× cheaper/faster for vision tables; override with OPENAI_RATE_CARD_MODEL
    const modelId = process.env.OPENAI_RATE_CARD_MODEL || "gpt-4o-mini";
    const model = openai(modelId);

    const content = buildExtractContent({
      rateCard,
      imageUrls,
      pdfTexts,
      pageImages,
    });

    // Pass 1 — single digitize (inventory folded into system prompt)
    const firstObject = await generateDraftObject(
      model,
      RATE_CARD_AI_SYSTEM_PROMPT,
      content
    );
    let draft = refineRateCardAiDraft(firstObject);
    let enriched = false;
    let repaired = false;
    let completeness = scoreDraftCompleteness(draft);

    console.info("ai-import first pass", {
      rawSections: Array.isArray(firstObject?.sections)
        ? firstObject.sections.length
        : 0,
      refinedSections: draft.sections.length,
      layout: draft.detectedLayout,
      completeness: completeness.score,
      gaps: completeness.gaps.slice(0, 4),
      pageImages: pageImages.length,
      pdfTextChunks: pdfTexts.length,
      model: modelId,
    });

    const followUpMedia = mediaForFollowUp(media);

    // Pass 2 — enrich when not publish-ready (spot grid / products incomplete)
    if (draft.sections.length > 0 && draftLooksThin(draft)) {
      try {
        const secondObject = await generateDraftObject(
          model,
          RATE_CARD_AI_SPOT_ENRICH_PROMPT,
          [
            {
              type: "text",
              text: `Prior sections: ${draft.sections
                .map((s) => `${s.title}(${s.kind},${s.rows.length} rows)`)
                .join(", ")}.
Completeness score ${completeness.score}/100.
Gaps: ${completeness.gaps.slice(0, 8).join("; ") || "spot/product coverage"}.
Improve the Spot Advert matrix + every missing product column with real printed prices.`,
            },
            ...followUpMedia,
          ]
        );
        draft = refineRateCardAiDraft(
          mergeRateCardAiDrafts(draft, secondObject)
        );
        enriched = true;
        completeness = scoreDraftCompleteness(draft);
      } catch (enrichErr) {
        const mapped = mapAiProviderError(enrichErr);
        if (mapped.status === 402 || mapped.status === 429 || mapped.status === 401) {
          throw Object.assign(new Error(mapped.error), {
            status: mapped.status,
          });
        }
        console.warn(
          "ai-import enrich pass failed:",
          enrichErr?.message || enrichErr
        );
      }
    }

    // Pass 3 — targeted repair when still incomplete but we have a usable base
    if (
      draft.sections.length > 0 &&
      draftLooksThin(draft) &&
      completeness.score >= 25 &&
      completeness.gaps.length > 0
    ) {
      try {
        const repairObject = await generateDraftObject(
          model,
          buildCompletenessRepairPrompt(completeness.gaps),
          [
            {
              type: "text",
              text: `Prior draft JSON (keep good rows, fill gaps only):
${JSON.stringify({
  detectedLayout: draft.detectedLayout,
  sections: draft.sections.map((s) => ({
    title: s.title,
    kind: s.kind,
    rows: s.rows.map((r) => ({
      segment: r.segment,
      days: r.days,
      timeRange: r.timeRange,
      rates: r.rates,
    })),
  })),
})}

Return a complete draft with gaps filled from the document.`,
            },
            ...followUpMedia,
          ]
        );
        draft = refineRateCardAiDraft(
          mergeRateCardAiDrafts(draft, repairObject)
        );
        repaired = true;
        completeness = scoreDraftCompleteness(draft);
      } catch (repairErr) {
        const mapped = mapAiProviderError(repairErr);
        if (mapped.status === 402 || mapped.status === 429 || mapped.status === 401) {
          throw Object.assign(new Error(mapped.error), {
            status: mapped.status,
          });
        }
        console.warn(
          "ai-import repair pass failed:",
          repairErr?.message || repairErr
        );
      }
    }

    // Recovery if still empty
    if (!draft.sections.length) {
      try {
        const recovery = await generateDraftObject(
          model,
          `You are a Ghana TV rate-card reader (Adom/UTV/Joy style).
Extract ALL visible prices. TVC uses rates.sec15–sec60 with Premium/M1–M4 (Mon–Fri and Sat–Sun when shown).
Flat products use rates.rate. Never return empty sections if numbers are visible.`,
          content
        );
        draft = refineRateCardAiDraft(recovery);
        completeness = scoreDraftCompleteness(draft);
      } catch (recoveryErr) {
        const mapped = mapAiProviderError(recoveryErr);
        if (mapped.status === 402 || mapped.status === 429 || mapped.status === 401) {
          throw Object.assign(new Error(mapped.error), {
            status: mapped.status,
          });
        }
        console.warn(
          "ai-import recovery failed:",
          recoveryErr?.message || recoveryErr
        );
      }
    }

    if (!draft.sections.length) {
      return NextResponse.json(
        {
          error:
            "AI couldn’t find priced sections. Try a clearer photo of the main rate table (or a sharper PDF page).",
          draft,
          debug: {
            pageImages: pageImages.length,
            imageUrls: imageUrls.length,
            pdfTextChunks: pdfTexts.length,
            model: modelId,
          },
        },
        { status: 422 }
      );
    }

    // Normalize Ghana product titles when model returns aliases
    draft = {
      ...draft,
      sections: draft.sections.map((section) => {
        const matched = matchGhanaProduct(section.title);
        return matched
          ? { ...section, title: matched.title, kind: matched.kind || section.kind }
          : section;
      }),
    };

    // Re-refine so summary/apply stay idempotent with the returned draft
    draft = refineRateCardAiDraft(draft);
    const summary = summarizeDraft(draft);
    if (!summary.sectionCount || !summary.rowCount) {
      return NextResponse.json(
        {
          error:
            "AI found labels but no usable prices. Try a clearer photo of the rate table (or a sharper PDF page).",
          draft,
          summary,
          debug: {
            pageImages: pageImages.length,
            imageUrls: imageUrls.length,
            pdfTextChunks: pdfTexts.length,
            model: modelId,
          },
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      draft,
      summary,
      model: modelId,
      enriched,
      repaired,
      completeness: {
        score: summary.completenessScore,
        gaps: summary.completenessGaps,
      },
    });
  } catch (error) {
    console.error("ai-import extract:", error);
    const mapped = mapAiProviderError(error);
    return NextResponse.json(
      { error: mapped.error },
      { status: error?.status || mapped.status }
    );
  }
}
