import { NextResponse } from "next/server";
import { openai } from "@ai-sdk/openai";
import { generateObject, generateText, NoObjectGeneratedError } from "ai";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import {
  buildInventoryPrompt,
  matchGhanaProduct,
} from "@/lib/rate-card-ai-domain";
import {
  RATE_CARD_AI_SYSTEM_PROMPT,
  RATE_CARD_AI_SPOT_ENRICH_PROMPT,
  draftNeedsSpotEnrichment,
  mergeRateCardAiDrafts,
  normalizeRateCardAiDraft,
  rateCardAiDraftSchema,
  rateCardInventorySchema,
  refineRateCardAiDraft,
  summarizeDraft,
} from "@/lib/rate-card-ai-import";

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

async function loadPdfBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to download PDF");
  return Buffer.from(await res.arrayBuffer());
}

async function extractPdfText(buf) {
  try {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buf });
    try {
      const parsed = await parser.getText();
      return String(parsed?.text || "").slice(0, 24000);
    } finally {
      await parser.destroy?.();
    }
  } catch {
    return "";
  }
}

async function extractPdfTables(buf) {
  try {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buf });
    try {
      const tables = await parser.getTable?.();
      if (!tables) return "";
      const pages = Array.isArray(tables?.pages) ? tables.pages : [];
      const lines = [];
      for (const page of pages.slice(0, 3)) {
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
      return lines.join("\n").slice(0, 20000);
    } finally {
      await parser.destroy?.();
    }
  } catch {
    return "";
  }
}

async function extractPdfPageImages(buf, maxPages = 3) {
  try {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buf });
    try {
      const shot = await parser.getScreenshot?.({
        first: 1,
        last: maxPages,
        imageDataUrl: true,
        scale: 2,
      });
      const pages = Array.isArray(shot?.pages) ? shot.pages : [];
      return pages
        .map((p) => p?.dataUrl || p?.imageDataUrl || null)
        .filter(Boolean)
        .slice(0, maxPages);
    } finally {
      await parser.destroy?.();
    }
  } catch (err) {
    console.warn("PDF screenshot failed:", err?.message || err);
    return [];
  }
}

function mediaParts({ imageUrls, pageImages, pdfTexts }) {
  const parts = [];
  for (const url of imageUrls.slice(0, 4)) {
    parts.push({ type: "image", image: url });
  }
  for (const dataUrl of pageImages.slice(0, 4)) {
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

function buildExtractContent({ rateCard, imageUrls, pdfTexts, pageImages, inventory }) {
  const inventoryHint = inventory
    ? `\nInventory from first look:\n${JSON.stringify(
        {
          stationName: inventory.stationName,
          detectedLayout: inventory.detectedLayout,
          hasSpotDurationGrid: inventory.hasSpotDurationGrid,
          products: inventory.products,
          segmentLabelsSeen: inventory.segmentLabelsSeen,
        },
        null,
        2
      )}\nExtract FULL prices for every listed product. Map titles to canonical names (TVC, LPM, Crawlers…).`
    : "";

  return [
    {
      type: "text",
      text: `Digitize this station rate card. Listing type: ${
        rateCard.listingType || "TV"
      }. Rate card title: ${rateCard.title || "Untitled"}.
${inventoryHint}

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
    const schemaFail =
      NoObjectGeneratedError.isInstance?.(err) ||
      /did not match schema|no object generated/i.test(String(err?.message || ""));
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

function missingProducts(inventory, draft) {
  const have = new Set(
    (draft.sections || []).map((s) => String(s.title || "").toLowerCase())
  );
  const missing = [];
  for (const product of inventory?.products || []) {
    const matched = matchGhanaProduct(product.title) || product;
    const title = matched.title || product.title;
    if (!have.has(String(title).toLowerCase())) {
      missing.push({
        title,
        kind: matched.kind || product.kind || "flat",
        notes: product.notes || null,
      });
    }
  }
  return missing;
}

/**
 * POST { files: [{ url, ufsUrl?, type?, name? }] }
 * Inventory → full extract → spot enrich → missing-product fill → refine.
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
      return NextResponse.json({ error: "Media agency not found" }, { status: 404 });
    }

    const rateCard = await db.rateCard.findFirst({
      where: { id: rateCardId, agencyId: mediaAgency.id },
      select: { id: true, listingType: true, title: true },
    });
    if (!rateCard) {
      return NextResponse.json({ error: "Rate card not found" }, { status: 404 });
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

    for (const file of files.slice(0, 4)) {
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
        const text = await extractPdfText(buf);
        const tables = await extractPdfTables(buf);
        if (text && text.length > 40) {
          pdfTexts.push(`PDF text (${name}):\n${text}`);
        }
        if (tables && tables.length > 40) {
          pdfTexts.push(`PDF tables (${name}):\n${tables}`);
        }
        const shots = await extractPdfPageImages(buf, 3);
        pageImages.push(...shots);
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

    const modelId = process.env.OPENAI_RATE_CARD_MODEL || "gpt-4o";
    const model = openai(modelId);

    // Pass 0 — inventory (what products / layout)
    let inventory = null;
    try {
      inventory = await generateWithSchema(model, {
        schema: rateCardInventorySchema,
        system: buildInventoryPrompt(),
        content: [
          {
            type: "text",
            text: `Inventory this ${rateCard.listingType || "TV"} rate card (${rateCard.title || "Untitled"}). Identify Ghana Premium/M1–M4 if present and list every product table/column.`,
          },
          ...media,
        ],
      });
      if (Array.isArray(inventory?.products)) {
        inventory.products = inventory.products.map((p) => {
          const matched = matchGhanaProduct(p.title);
          return matched
            ? { ...p, title: matched.title, kind: matched.kind }
            : p;
        });
      }
    } catch (invErr) {
      console.warn("ai-import inventory failed:", invErr?.message || invErr);
    }

    const content = buildExtractContent({
      rateCard,
      imageUrls,
      pdfTexts,
      pageImages,
      inventory,
    });

    // Pass 1 — full digitize
    const firstObject = await generateDraftObject(
      model,
      RATE_CARD_AI_SYSTEM_PROMPT,
      content
    );
    let draft = refineRateCardAiDraft(firstObject);
    let enriched = false;
    let filledMissing = false;

    console.info("ai-import first pass", {
      inventoryProducts: inventory?.products?.length || 0,
      rawSections: Array.isArray(firstObject?.sections)
        ? firstObject.sections.length
        : 0,
      refinedSections: draft.sections.length,
      layout: draft.detectedLayout,
      pageImages: pageImages.length,
    });

    // Pass 2 — spot grid enrich when thin
    if (draftNeedsSpotEnrichment(draft) && draft.sections.length > 0) {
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
Inventory products still expected: ${(inventory?.products || [])
                .map((p) => p.title)
                .join(", ") || "unknown"}.
Improve the Spot Advert matrix + product columns.`,
            },
            ...media.filter((p) => p.type === "image"),
            ...media.filter(
              (p) =>
                p.type === "text" &&
                String(p.text || "").startsWith("Extracted PDF")
            ),
          ]
        );
        draft = refineRateCardAiDraft(mergeRateCardAiDrafts(draft, secondObject));
        enriched = true;
      } catch (enrichErr) {
        console.warn(
          "ai-import enrich pass failed:",
          enrichErr?.message || enrichErr
        );
      }
    }

    // Pass 3 — fill products inventory saw but draft still missing
    const stillMissing = missingProducts(inventory, draft);
    if (stillMissing.length && draft.sections.length > 0) {
      try {
        const fillObject = await generateDraftObject(
          model,
          `${RATE_CARD_AI_SYSTEM_PROMPT}

Focused fill pass: extract ONLY these missing products (with real prices from the document):
${stillMissing.map((p) => `- ${p.title} (${p.kind})`).join("\n")}
Return a draft whose sections array contains these products. Do not invent prices.`,
          [
            {
              type: "text",
              text: `Missing from draft: ${stillMissing
                .map((p) => p.title)
                .join(", ")}. Pull their prices from the card.`,
            },
            ...media.filter((p) => p.type === "image"),
            ...media.filter(
              (p) =>
                p.type === "text" &&
                String(p.text || "").startsWith("Extracted PDF")
            ),
          ]
        );
        draft = refineRateCardAiDraft(mergeRateCardAiDrafts(draft, fillObject));
        filledMissing = true;
      } catch (fillErr) {
        console.warn(
          "ai-import missing-product fill failed:",
          fillErr?.message || fillErr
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
          inventory,
          debug: {
            pageImages: pageImages.length,
            imageUrls: imageUrls.length,
            pdfTextChunks: pdfTexts.length,
          },
        },
        { status: 422 }
      );
    }

    if (inventory?.stationName && !draft.stationName) {
      draft = { ...draft, stationName: inventory.stationName };
    }

    return NextResponse.json({
      success: true,
      draft,
      summary: summarizeDraft(draft),
      inventory,
      model: modelId,
      enriched,
      filledMissing,
    });
  } catch (error) {
    console.error("ai-import extract:", error);
    return NextResponse.json(
      {
        error: error.message || "Failed to extract rate card",
      },
      { status: 500 }
    );
  }
}
