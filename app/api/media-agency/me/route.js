import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { checkUser } from "@/lib/checkUser";
import {
  effectiveAgencyMediaType,
  isMediaAgencyAdminEmail,
  normalizeMediaAgencyType,
  normalizeMediaAgencyTypes,
  primaryFromMediaTypes,
  resolveAgencyMediaTypes,
} from "@/lib/media-agency-type";

/**
 * GET /api/media-agency/me — current agency profile (incl. mediaTypes)
 */
export async function GET() {
  try {
    const user = await checkUser();
    if (!user || user.role !== "MEDIA_AGENCY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const agency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        agencyName: true,
        contactName: true,
        email: true,
        primaryMediaType: true,
        mediaTypes: true,
        verificationStatus: true,
      },
    });

    if (!agency) {
      return NextResponse.json(
        { error: "Media agency not found" },
        { status: 404 }
      );
    }

    const isMediaAdmin =
      isMediaAgencyAdminEmail(user.email) ||
      isMediaAgencyAdminEmail(agency.email);

    const scopedMediaTypes = resolveAgencyMediaTypes({
      email: user.email,
      agencyEmail: agency.email,
      primaryMediaType: agency.primaryMediaType,
      mediaTypes: agency.mediaTypes,
      isMediaAdmin,
    });

    return NextResponse.json({
      success: true,
      agency: {
        ...agency,
        isMediaAdmin,
        // null = all types (admin) or multi-type / unset
        scopedMediaType: effectiveAgencyMediaType({
          email: user.email,
          agencyEmail: agency.email,
          primaryMediaType: agency.primaryMediaType,
          mediaTypes: agency.mediaTypes,
          isMediaAdmin,
        }),
        scopedMediaTypes: isMediaAdmin
          ? null
          : scopedMediaTypes.length
            ? scopedMediaTypes
            : null,
      },
    });
  } catch (error) {
    console.error("Error fetching media agency profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch agency profile" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/media-agency/me — set mediaTypes (for Google / legacy accounts)
 */
export async function PATCH(request) {
  try {
    const user = await checkUser();
    if (!user || user.role !== "MEDIA_AGENCY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const mediaTypes = normalizeMediaAgencyTypes(
      body.mediaTypes?.length ? body.mediaTypes : body.primaryMediaType
    );
    const primaryMediaType =
      primaryFromMediaTypes(mediaTypes) ||
      normalizeMediaAgencyType(body.primaryMediaType);

    if (!mediaTypes.length || !primaryMediaType) {
      return NextResponse.json(
        { error: "Choose at least one media type" },
        { status: 400 }
      );
    }

    const agency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
      select: { id: true, primaryMediaType: true, mediaTypes: true },
    });

    if (!agency) {
      return NextResponse.json(
        { error: "Media agency not found" },
        { status: 404 }
      );
    }

    const isMediaAdmin = isMediaAgencyAdminEmail(user.email);
    const hasExisting =
      Boolean(agency.primaryMediaType) ||
      (Array.isArray(agency.mediaTypes) && agency.mediaTypes.length > 0);

    // Allow first-time set; block changing once set (keeps vertical stable).
    // Media admins may leave type unset / change freely for multi-vertical QA.
    if (!isMediaAdmin && hasExisting) {
      const existing = resolveAgencyMediaTypes({
        primaryMediaType: agency.primaryMediaType,
        mediaTypes: agency.mediaTypes,
      });
      const same =
        existing.length === mediaTypes.length &&
        existing.every((t, i) => t === mediaTypes[i]);
      if (!same) {
        return NextResponse.json(
          {
            error:
              "Media type is already set for this agency. Contact support to change it.",
          },
          { status: 400 }
        );
      }
    }

    const updated = await db.mediaAgency.update({
      where: { id: agency.id },
      data: { primaryMediaType, mediaTypes },
      select: {
        id: true,
        agencyName: true,
        primaryMediaType: true,
        mediaTypes: true,
        verificationStatus: true,
      },
    });

    return NextResponse.json({ success: true, agency: updated });
  } catch (error) {
    console.error("Error updating media agency profile:", error);
    return NextResponse.json(
      { error: "Failed to update agency profile" },
      { status: 500 }
    );
  }
}
