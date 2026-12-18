import { NextResponse } from "next/server";
import { checkUser } from "@/lib/checkUser";
import { db } from "@/lib/prisma";
import {
  applyEditActions,
  loadRateCardForAgency,
  validateEditActions,
} from "@/lib/rate-card-ai-edit";

/**
 * POST { actions: EditAction[] }
 * Applies validated rate-card edits after user approval in Payollar AI.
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

    const body = await request.json();
    const actions = Array.isArray(body?.actions) ? body.actions : [];
    if (!actions.length) {
      return NextResponse.json({ error: "No actions to apply" }, { status: 400 });
    }

    const rateCard = await loadRateCardForAgency(rateCardId, mediaAgency.id);
    if (!rateCard) {
      return NextResponse.json({ error: "Rate card not found" }, { status: 404 });
    }

    // Re-validate against live data (don't trust client blindly)
    const validated = validateEditActions(rateCard, actions);
    if (validated.errors.length && !validated.actions.length) {
      return NextResponse.json(
        { error: validated.errors.join("; "), errors: validated.errors },
        { status: 400 }
      );
    }

    const results = await applyEditActions(validated.actions);

    return NextResponse.json({
      success: true,
      applied: results.length,
      lines: validated.lines,
      warnings: validated.errors,
      results,
    });
  } catch (error) {
    console.error("ai-edit apply:", error);
    return NextResponse.json(
      { error: error.message || "Failed to apply edits" },
      { status: 500 }
    );
  }
}
