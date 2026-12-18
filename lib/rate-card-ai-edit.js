/**
 * Rate-card AI edit: snapshot + validate + apply (MVP).
 */

import { db } from "@/lib/prisma";

function getRole(column) {
  if (!column?.config || typeof column.config !== "object") return null;
  return column.config.role ?? null;
}

function norm(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ");
}

function columnMatchesName(column, name) {
  const n = norm(name);
  const colName = norm(column.name);
  if (!n || !colName) return false;
  if (colName === n) return true;
  // "30" / "30 secs" / "30s"
  const digits = n.replace(/[^0-9]/g, "");
  if (digits && colName.includes(digits) && /sec|mins?|rate/i.test(colName + n)) {
    return true;
  }
  if (n === "rate" && /^rate$/i.test(column.name)) return true;
  return colName.includes(n) || n.includes(colName);
}

export async function loadRateCardForAgency(rateCardId, agencyId) {
  return db.rateCard.findFirst({
    where: { id: rateCardId, agencyId },
    include: {
      sections: {
        orderBy: { sortOrder: "asc" },
        include: {
          tables: {
            orderBy: { sortOrder: "asc" },
            include: {
              columns: { orderBy: { displayOrder: "asc" } },
              rows: {
                orderBy: { sortOrder: "asc" },
                include: { cells: true },
              },
            },
          },
        },
      },
    },
  });
}

/** Compact snapshot for the model (no huge payloads). */
export function buildRateCardSnapshot(rateCard) {
  if (!rateCard) return null;
  return {
    rateCardId: rateCard.id,
    title: rateCard.title,
    isPublished: rateCard.isPublished,
    sections: (rateCard.sections || []).map((section) => ({
      id: section.id,
      title: section.title,
      kind: section.kind || "spot",
      tables: (section.tables || []).map((table) => {
        const cols = table.columns || [];
        const timeClassCol = cols.find((c) => getRole(c) === "time_class");
        const dayCol = cols.find((c) => getRole(c) === "day_band");
        const timeRangeCol = cols.find((c) => getRole(c) === "time_range");
        return {
          id: table.id,
          title: table.title,
          columns: cols.map((c) => ({
            id: c.id,
            name: c.name,
            role: getRole(c),
            dataType: c.dataType,
            options: Array.isArray(c.config?.options) ? c.config.options : null,
          })),
          segmentOptions: Array.isArray(timeClassCol?.config?.options)
            ? timeClassCol.config.options
            : null,
          rows: (table.rows || []).slice(0, 40).map((row) => {
            const cellMap = {};
            for (const cell of row.cells || []) {
              const col = cols.find((c) => c.id === cell.columnId);
              if (col) cellMap[col.name] = cell.value;
            }
            return {
              id: row.id,
              segment: timeClassCol
                ? cellMap[timeClassCol.name] || null
                : null,
              days: dayCol ? cellMap[dayCol.name] || null : null,
              timeRange: timeRangeCol
                ? cellMap[timeRangeCol.name] || null
                : null,
              cells: cellMap,
            };
          }),
        };
      }),
    })),
  };
}

function findSection(rateCard, sectionTitle) {
  const key = norm(sectionTitle);
  if (!key) return rateCard.sections?.[0] || null;
  return (
    (rateCard.sections || []).find((s) => norm(s.title) === key) ||
    (rateCard.sections || []).find((s) => norm(s.title).includes(key)) ||
    null
  );
}

function findTable(section, tableTitle) {
  if (!section?.tables?.length) return null;
  if (!tableTitle) return section.tables[0];
  const key = norm(tableTitle);
  return (
    section.tables.find((t) => norm(t.title) === key) || section.tables[0]
  );
}

function findRow(table, { segment, days, timeRange, rowId }) {
  if (rowId) {
    return (table.rows || []).find((r) => r.id === rowId) || null;
  }
  const cols = table.columns || [];
  const timeClassCol = cols.find((c) => getRole(c) === "time_class");
  const dayCol = cols.find((c) => getRole(c) === "day_band");
  const timeRangeCol = cols.find((c) => getRole(c) === "time_range");

  const getCell = (row, col) => {
    if (!col) return "";
    const cell = (row.cells || []).find((c) => c.columnId === col.id);
    return cell?.value != null ? String(cell.value) : "";
  };

  return (
    (table.rows || []).find((row) => {
      if (segment && timeClassCol) {
        if (norm(getCell(row, timeClassCol)) !== norm(segment)) return false;
      }
      if (days && dayCol) {
        if (norm(getCell(row, dayCol)) !== norm(days)) return false;
      }
      if (timeRange && timeRangeCol) {
        if (norm(getCell(row, timeRangeCol)) !== norm(timeRange)) return false;
      }
      return true;
    }) || null
  );
}

function findColumn(table, columnName) {
  return (table.columns || []).find((c) => columnMatchesName(c, columnName)) || null;
}

/**
 * Validate actions against live card; return normalized actions + human summary lines.
 */
export function validateEditActions(rateCard, actions) {
  const errors = [];
  const normalized = [];
  const lines = [];

  for (const raw of actions || []) {
    const type = String(raw?.type || "").trim();
    if (type === "rename_segment") {
      const section = findSection(rateCard, raw.sectionTitle);
      if (!section) {
        errors.push(`Section not found for rename: ${raw.sectionTitle || "(first)"}`);
        continue;
      }
      const table = findTable(section, raw.tableTitle);
      const col = (table?.columns || []).find((c) => getRole(c) === "time_class");
      if (!col) {
        errors.push(`No Time Class / Segment column in ${section.title}`);
        continue;
      }
      const from = String(raw.from || "").trim();
      const to = String(raw.to || "").trim();
      if (!from || !to) {
        errors.push("rename_segment needs from and to");
        continue;
      }
      normalized.push({
        type,
        sectionId: section.id,
        sectionTitle: section.title,
        tableId: table.id,
        columnId: col.id,
        from,
        to,
      });
      lines.push(`Rename segment “${from}” → “${to}” in ${section.title}`);
      continue;
    }

    if (type === "set_segment_options") {
      const section = findSection(rateCard, raw.sectionTitle);
      if (!section) {
        errors.push(`Section not found: ${raw.sectionTitle || "(first)"}`);
        continue;
      }
      const table = findTable(section, raw.tableTitle);
      const col = (table?.columns || []).find((c) => getRole(c) === "time_class");
      if (!col) {
        errors.push(`No segment column in ${section.title}`);
        continue;
      }
      const options = (raw.options || [])
        .map((o) => String(o || "").trim())
        .filter(Boolean);
      if (!options.length) {
        errors.push("set_segment_options needs options[]");
        continue;
      }
      normalized.push({
        type,
        sectionId: section.id,
        sectionTitle: section.title,
        tableId: table.id,
        columnId: col.id,
        options,
      });
      lines.push(
        `Set segment list on ${section.title}: ${options.join(", ")}`
      );
      continue;
    }

    if (type === "set_cell") {
      const section = findSection(rateCard, raw.sectionTitle);
      if (!section) {
        errors.push(`Section not found: ${raw.sectionTitle || "(first)"}`);
        continue;
      }
      const table = findTable(section, raw.tableTitle);
      const row = findRow(table, raw);
      if (!row) {
        errors.push(
          `Row not found in ${section.title} (${raw.segment || "?"} / ${raw.days || "?"})`
        );
        continue;
      }
      const column = findColumn(table, raw.columnName);
      if (!column) {
        errors.push(
          `Column “${raw.columnName}” not found in ${section.title}`
        );
        continue;
      }
      const value =
        raw.value == null || raw.value === ""
          ? null
          : String(raw.value).trim();
      normalized.push({
        type,
        sectionTitle: section.title,
        tableId: table.id,
        rowId: row.id,
        columnId: column.id,
        columnName: column.name,
        value,
        segment: raw.segment || null,
        days: raw.days || null,
      });
      lines.push(
        `Set ${column.name} = ${value ?? "(empty)"} on ${section.title} / ${raw.segment || "row"} ${raw.days || ""}`.trim()
      );
      continue;
    }

    if (type === "add_row") {
      const section = findSection(rateCard, raw.sectionTitle);
      if (!section) {
        errors.push(`Section not found: ${raw.sectionTitle || "(first)"}`);
        continue;
      }
      const table = findTable(section, raw.tableTitle);
      if (!table) {
        errors.push(`No table in ${section.title}`);
        continue;
      }
      const cells = [];
      const cols = table.columns || [];
      const timeClassCol = cols.find((c) => getRole(c) === "time_class");
      const dayCol = cols.find((c) => getRole(c) === "day_band");
      const timeRangeCol = cols.find((c) => getRole(c) === "time_range");
      if (raw.segment && timeClassCol) {
        cells.push({ columnId: timeClassCol.id, value: String(raw.segment) });
      }
      if (raw.days && dayCol) {
        cells.push({ columnId: dayCol.id, value: String(raw.days) });
      }
      if (raw.timeRange && timeRangeCol) {
        cells.push({
          columnId: timeRangeCol.id,
          value: String(raw.timeRange),
        });
      }
      const rates =
        raw.rates && typeof raw.rates === "object" ? raw.rates : {};
      for (const [colName, val] of Object.entries(rates)) {
        const col = findColumn(table, colName);
        if (col && val != null && val !== "") {
          cells.push({ columnId: col.id, value: String(val) });
        }
      }
      normalized.push({
        type,
        sectionTitle: section.title,
        tableId: table.id,
        cells,
        segment: raw.segment || null,
        days: raw.days || null,
      });
      lines.push(
        `Add row ${raw.segment || ""} ${raw.days || ""} in ${section.title}`.trim()
      );
      continue;
    }

    errors.push(`Unknown action type: ${type || "(empty)"}`);
  }

  return { actions: normalized, lines, errors };
}

export async function applyEditActions(actions) {
  const results = [];
  for (const action of actions) {
    if (action.type === "rename_segment") {
      const column = await db.smartTableColumn.findUnique({
        where: { id: action.columnId },
      });
      if (!column) throw new Error("Segment column missing");
      const prev =
        column.config && typeof column.config === "object"
          ? column.config
          : {};
      const options = Array.isArray(prev.options) ? [...prev.options] : [];
      const idx = options.findIndex((o) => String(o) === action.from);
      if (idx >= 0) options[idx] = action.to;
      else if (!options.includes(action.to)) options.push(action.to);

      await db.$transaction(async (tx) => {
        await tx.smartTableColumn.update({
          where: { id: action.columnId },
          data: { config: { ...prev, options } },
        });
        await tx.smartTableCell.updateMany({
          where: { columnId: action.columnId, value: action.from },
          data: { value: action.to },
        });
      });
      results.push({ type: action.type, ok: true });
      continue;
    }

    if (action.type === "set_segment_options") {
      const column = await db.smartTableColumn.findUnique({
        where: { id: action.columnId },
      });
      if (!column) throw new Error("Segment column missing");
      const prev =
        column.config && typeof column.config === "object"
          ? column.config
          : {};
      await db.smartTableColumn.update({
        where: { id: action.columnId },
        data: {
          config: {
            ...prev,
            role: prev.role || "time_class",
            options: action.options,
          },
        },
      });
      results.push({ type: action.type, ok: true });
      continue;
    }

    if (action.type === "set_cell") {
      await db.smartTableCell.upsert({
        where: {
          rowId_columnId: {
            rowId: action.rowId,
            columnId: action.columnId,
          },
        },
        create: {
          rowId: action.rowId,
          columnId: action.columnId,
          value: action.value,
        },
        update: { value: action.value },
      });
      results.push({ type: action.type, ok: true });
      continue;
    }

    if (action.type === "add_row") {
      const maxRow = await db.smartTableRow.findFirst({
        where: { tableId: action.tableId },
        orderBy: { sortOrder: "desc" },
      });
      const sortOrder = maxRow ? maxRow.sortOrder + 1 : 0;
      await db.smartTableRow.create({
        data: {
          tableId: action.tableId,
          isBookable: true,
          sortOrder,
          cells: action.cells?.length
            ? {
                create: action.cells.map((c) => ({
                  columnId: c.columnId,
                  value: c.value ?? null,
                })),
              }
            : undefined,
        },
      });
      results.push({ type: action.type, ok: true });
      continue;
    }
  }
  return results;
}
