import { NextResponse } from "next/server";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import {
  applyRateCardAiDraft,
  refineRateCardAiDraft,
} from "@/lib/rate-card-ai-import";

/**
 * POST { draft, replaceExisting?: boolean }
 * Creates Smart rate card sections/tables/rows from an AI draft.
 */
export async function POST(request, { params }) {
  try {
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
      select: { id: true, listingType: true },
    });
    if (!rateCard) {
      return NextResponse.json({ error: "Rate card not found" }, { status: 404 });
    }

    const body = await request.json();
    const draft = refineRateCardAiDraft(body?.draft);
    if (!draft.sections.length) {
      return NextResponse.json(
        { error: "Draft has no sections to apply" },
        { status: 400 }
      );
    }

    const result = await applyRateCardAiDraft(db, {
      rateCardId: rateCard.id,
      draft,
      listingType: rateCard.listingType || "TV",
      replaceExisting: Boolean(body?.replaceExisting),
    });

    const applied = result.created.filter((c) => !c.skipped).length;
    const skipped = result.created.filter((c) => c.skipped).length;
    const replaced = result.created.filter((c) => c.replaced).length;

    return NextResponse.json({
      success: true,
      applied,
      skipped,
      replaced,
      created: result.created,
      draft: result.draft,
    });
  } catch (error) {
    console.error("ai-import apply:", error);
    return NextResponse.json(
      { error: error.message || "Failed to apply rate card draft" },
      { status: 500 }
    );
  }
}
