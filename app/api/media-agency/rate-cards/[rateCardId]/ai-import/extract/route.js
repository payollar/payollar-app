import { NextResponse } from "next/server";
import { openai } from "@ai-sdk/openai";
import { generateObject, generateText, NoObjectGeneratedError } from "ai";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import { matchGhanaProduct } from "@/lib/rate-card-ai-domain";
import {
  RATE_CARD_AI_SYSTEM_PROMPT,
  RATE_CARD_AI_SPOT_ENRICH_PROMPT,
  draftNeedsSpotEnrichment,
  mergeRateCardAiDrafts,
  refineRateCardAiDraft,
  rateCardAiDraftSchema,
  summarizeDraft,
} from "@/lib/rate-card-ai-import";

export const maxDuration = 90;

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

/** OpenAI billing/quota ≠ Payollar app credits */
function mapAiProviderError(error) {
  const msg = String(
    error?.message ||
      error?.data?.error?.message ||
      error?.cause?.message ||
      error ||
      ""
  );
  const code = String(
    error?.code ||
      error?.data?.error?.code ||
      error?.cause?.code ||
      ""
  );
  const blob = `${msg} ${code}`.toLowerCase();

  if (
    /insufficient_quota|exceeded.?your.?current.?quota|billing_not_active|payment_required|out of credits?|credit balance|you exceeded your current quota/.test(
      blob
    )
  ) {
    return {
      status: 402,
      error:
        "OpenAI API quota/billing is exhausted on this API key — not Payollar app credits. Check billing & usage limits at platform.openai.com, then retry.",
    };
  }
  if (/rate.?limit|429|too many requests/.test(blob)) {
    return {
      status: 429,
      error: "OpenAI rate limit hit. Wait a few seconds and try again.",
    };
  }
  if (/invalid.?api.?key|incorrect api key|authentication/i.test(blob)) {
    return {
      status: 401,
      error: "OpenAI API key is invalid. Update OPENAI_API_KEY and restart.",
    };
  }
  return {
    status: 500,
    error: msg || "Failed to extract rate card",
  };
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
      text: `Digitize this station rate card. Listing type: ${
        rateCard.listingType || "TV"
      }. Rate card title: ${rateCard.title || "Untitled"}.

Extract EVERY priced product/table (TVC, LPM, Crawlers, Mentions, Documentaries, etc.).
Use Premium/M1–M4 when printed. rates.sec15/sec30/sec45/sec60 for TVC; rates.rate for flat products; rates.min5… for documentaries.
Never return an empty sections array if prices are visible.`,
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

/** Only run expensive enrich when the first pass is clearly incomplete. */
function draftLooksThin(draft) {
  if (!draft?.sections?.length) return true;
  const tvc =
    draft.sections.find((s) => String(s.title || "").toLowerCase() === "tvc") ||
    draft.sections.find((s) => s.kind === "spot");
  const tvcRows = tvc?.rows?.length || 0;
  const totalRows = draft.sections.reduce(
    (n, s) => n + (Array.isArray(s.rows) ? s.rows.length : 0),
    0
  );
  // Skip enrich when we already have a usable spot grid (avoids schema-miss churn)
  if (tvcRows >= 4 && totalRows >= 4) return false;
  if (tvcRows >= 6) return false;
  return tvcRows < 4 || draftNeedsSpotEnrichment(draft);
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
        const analyzed = await analyzePdf(buf, { name, maxPages: 2 });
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

    console.info("ai-import first pass", {
      rawSections: Array.isArray(firstObject?.sections)
        ? firstObject.sections.length
        : 0,
      refinedSections: draft.sections.length,
      layout: draft.detectedLayout,
      pageImages: pageImages.length,
      pdfTextChunks: pdfTexts.length,
      model: modelId,
    });

    // Pass 2 — only when thin (spot grid weak / few rows)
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
Improve the Spot Advert matrix + any missing product columns with real prices.`,
            },
            ...media.filter((p) => p.type === "image"),
            ...media.filter(
              (p) =>
                p.type === "text" &&
                String(p.text || "").startsWith("Extracted PDF")
            ),
          ]
        );
        draft = refineRateCardAiDraft(
          mergeRateCardAiDrafts(draft, secondObject)
        );
        enriched = true;
      } catch (enrichErr) {
        const mapped = mapAiProviderError(enrichErr);
        if (mapped.status === 402 || mapped.status === 429) {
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

    // Recovery if still empty
    if (!draft.sections.length) {
      try {
        const recovery = await generateDraftObject(
          model,
          `You are a Ghana TV rate-card reader (Adom/UTV/Joy style).
Extract ALL visible prices. TVC uses rates.sec15–sec60 with Premium/M1–M4.
Flat products use rates.rate. Never return empty sections if numbers are visible.`,
          content
        );
        draft = refineRateCardAiDraft(recovery);
      } catch (recoveryErr) {
        const mapped = mapAiProviderError(recoveryErr);
        if (mapped.status === 402 || mapped.status === 429) {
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
