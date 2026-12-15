import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { checkUser } from "@/lib/checkUser";
import {
  GHANA_TV_SEGMENT_OPTIONS,
  GHANA_TV_SEGMENT_ROWS,
} from "@/lib/rate-card-ghana-segments";

function getRole(column) {
  if (!column?.config || typeof column.config !== "object") return null;
  return column.config.role ?? null;
}

function isTimeClassColumn(column) {
  return (
    getRole(column) === "time_class" ||
    /time\s*class|segment|variant|daypart|package/i.test(column?.name || "")
  );
}

function isDayBandColumn(column) {
  return (
    getRole(column) === "day_band" ||
    /^(days?|day\s*band)$/i.test(String(column?.name || "").trim())
  );
}

function isTimeRangeColumn(column) {
  return (
    getRole(column) === "time_range" ||
    /^time\s*range$/i.test(String(column?.name || "").trim())
  );
}

function isProgramsColumn(column) {
  return (
    getRole(column) === "programs" ||
    /^(programs|programmes)$/i.test(String(column?.name || "").trim())
  );
}

function isAdTypeColumn(column) {
  return (
    getRole(column) === "ad_type_identifier" ||
    /^ad\s*type$/i.test(String(column?.name || "").trim())
  );
}

/**
 * POST — apply optional Ghana TV dayparts (Premium + M1–M4) to a rates table.
 * Replaces empty/starter rows; refuses if rows already have bookings.
 */
export async function POST(request, { params }) {
  try {
    const { tableId } = await params;
    const user = await checkUser();
    if (!user || user.role !== "MEDIA_AGENCY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const mediaAgency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
    });
    if (!mediaAgency) {
      return NextResponse.json({ error: "Media agency not found" }, { status: 404 });
    }

    const table = await db.smartTable.findFirst({
      where: {
        id: tableId,
        section: { rateCard: { agencyId: mediaAgency.id } },
      },
      include: {
        columns: { orderBy: { displayOrder: "asc" } },
        rows: {
          orderBy: { sortOrder: "asc" },
          include: {
            cells: true,
            _count: { select: { bookingItems: true } },
          },
        },
      },
    });

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const timeClassCol = table.columns.find(isTimeClassColumn);
    if (!timeClassCol) {
      return NextResponse.json(
        { error: "This table has no segment column to apply dayparts to" },
        { status: 400 }
      );
    }

    const hasBookings = table.rows.some((r) => r._count.bookingItems > 0);
    if (hasBookings) {
      return NextResponse.json(
        {
          error:
            "This table already has bookings — add Premium/M1–M4 segments manually instead of replacing rows",
        },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const mode = body?.mode === "compact" ? "compact" : "full";
    const seedRows =
      mode === "compact"
        ? GHANA_TV_SEGMENT_OPTIONS.flatMap((segment) =>
            ["Mon–Fri", "Sat–Sun"].map((days) => ({
              segment,
              days,
              timeRange:
                segment === "Premium"
                  ? ""
                  : GHANA_TV_SEGMENT_ROWS.find(
                      (r) => r.segment === segment && r.days === days
                    )?.timeRange || "",
              programs: segment === "Premium" ? "Premium programming" : "",
            }))
          )
        : GHANA_TV_SEGMENT_ROWS;

    const dayBandCol = table.columns.find(isDayBandColumn);
    const timeRangeCol = table.columns.find(isTimeRangeColumn);
    const programsCol = table.columns.find(isProgramsColumn);
    const adTypeCol = table.columns.find(isAdTypeColumn);

    let adTypeValue = "";
    if (adTypeCol && table.rows[0]) {
      const cell = table.rows[0].cells.find((c) => c.columnId === adTypeCol.id);
      adTypeValue = cell?.value || "";
    }

    // Update segment dropdown options
    const prevConfig =
      timeClassCol.config && typeof timeClassCol.config === "object"
        ? timeClassCol.config
        : {};
    await db.smartTableColumn.update({
      where: { id: timeClassCol.id },
      data: {
        config: {
          ...prevConfig,
          role: prevConfig.role || "time_class",
          options: GHANA_TV_SEGMENT_OPTIONS,
          placeholder: "Premium, M1–M4…",
        },
      },
    });

    // Replace rows
    await db.smartTableRow.deleteMany({ where: { tableId: table.id } });

    for (let i = 0; i < seedRows.length; i++) {
      const def = seedRows[i];
      const row = await db.smartTableRow.create({
        data: {
          tableId: table.id,
          isBookable: true,
          sortOrder: i,
        },
      });

      const cells = [];
      if (adTypeCol) {
        cells.push({
          rowId: row.id,
          columnId: adTypeCol.id,
          value: adTypeValue || null,
        });
      }
      cells.push({
        rowId: row.id,
        columnId: timeClassCol.id,
        value: def.segment,
      });
      if (dayBandCol) {
        cells.push({
          rowId: row.id,
          columnId: dayBandCol.id,
          value: def.days,
        });
      }
      if (timeRangeCol) {
        cells.push({
          rowId: row.id,
          columnId: timeRangeCol.id,
          value: def.timeRange || null,
        });
      }
      if (programsCol && def.programs) {
        cells.push({
          rowId: row.id,
          columnId: programsCol.id,
          value: def.programs,
        });
      }

      if (cells.length) {
        await db.smartTableCell.createMany({ data: cells });
      }
    }

    const refreshed = await db.smartTable.findUnique({
      where: { id: table.id },
      include: {
        columns: { orderBy: { displayOrder: "asc" } },
        rows: {
          orderBy: { sortOrder: "asc" },
          include: { cells: { include: { column: true } } },
        },
      },
    });

    return NextResponse.json({
      success: true,
      table: refreshed,
      applied: seedRows.length,
      segments: GHANA_TV_SEGMENT_OPTIONS,
    });
  } catch (error) {
    console.error("apply-ghana-segments:", error);
    return NextResponse.json(
      { error: error.message || "Failed to apply Ghana segments" },
      { status: 500 }
    );
  }
}
