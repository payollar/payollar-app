"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Trash2,
  GripVertical,
  Edit,
  X,
  Check,
  Settings,
  Type,
  Hash,
  DollarSign,
  List,
  ToggleLeft,
  FileText,
  MoreHorizontal,
  Filter,
  ArrowUpDown,
  Search,
  Maximize2,
  Minimize2,
  Copy,
  ChevronDown,
  Clock,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  PROGRAMS_COLUMN_PAYLOAD,
  IMPRESSIONS_COLUMN_PAYLOAD,
  getColumnEmptyHint,
  nextImpressionsDisplayOrder,
  tableNeedsProgramsColumn,
  tableNeedsImpressionsColumn,
} from "@/lib/rate-card-programs";
import {
  TIME_RANGE_COLUMN_PAYLOAD,
  isTimeRangeColumn,
  nextTimeRangeDisplayOrder,
  tableNeedsTimeRangeColumn,
} from "@/lib/rate-card-time-range";
import {
  SMART_TABLE_CURRENCIES,
  getColumnCurrency,
  getTableCurrency,
  formatSmartTableMoney,
  currencyConfigPatch,
} from "@/lib/smart-table-currency";
import { TimeRangeCell } from "./time-range-cell";

const COLUMN_DATA_TYPES = [
  { value: "TEXT", label: "Text", icon: Type },
  { value: "NUMBER", label: "Number", icon: Hash },
  { value: "CURRENCY", label: "Currency", icon: DollarSign },
  { value: "DROPDOWN", label: "Dropdown", icon: List },
  { value: "BOOLEAN", label: "Boolean", icon: ToggleLeft },
  { value: "NOTES", label: "Notes", icon: FileText },
];

// Color palette for dropdown tags (like in the screenshot)
const DROPDOWN_COLORS = [
  "bg-orange-500/20 text-orange-700 dark:text-orange-400 border-orange-500/30",
  "bg-red-500/20 text-red-700 dark:text-red-400 border-red-500/30",
  "bg-gray-500/20 text-gray-700 dark:text-gray-400 border-gray-500/30",
  "bg-blue-500/20 text-blue-700 dark:text-blue-400 border-blue-500/30",
  "bg-green-500/20 text-green-700 dark:text-green-400 border-green-500/30",
  "bg-purple-500/20 text-purple-700 dark:text-purple-400 border-purple-500/30",
  "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 border-yellow-500/30",
];

const getColumnIcon = (dataType) => {
  const type = COLUMN_DATA_TYPES.find((t) => t.value === dataType);
  return type?.icon || Type;
};

function CurrencyColumnGlyph({ column, className = "h-3.5 w-3.5" }) {
  const { symbol } = getColumnCurrency(column);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center text-[11px] font-semibold leading-none text-muted-foreground ${className}`}
      aria-hidden
    >
      {symbol}
    </span>
  );
}

const getDropdownColor = (index) => {
  return DROPDOWN_COLORS[index % DROPDOWN_COLORS.length];
};

/** In-flight locks so React Strict Mode doesn't double-create columns */
const ensureColumnInFlight = new Set();

export function SmartTableEditor({ table, onUpdate, sectionKind = "spot" }) {
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [editingCell, setEditingCell] = useState(null);
  const [editingCellValue, setEditingCellValue] = useState("");
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState("");
  const [newColumnType, setNewColumnType] = useState("TEXT");
  const [newColumnOptions, setNewColumnOptions] = useState("");
  const [editingColumn, setEditingColumn] = useState(null);
  /** @type {[{ id: string, original: string, value: string }]} */
  const [editingColumnOptions, setEditingColumnOptions] = useState([]);
  const [savingColumn, setSavingColumn] = useState(false);
  const [showColumnAdvanced, setShowColumnAdvanced] = useState(false);
  const [selectedRows, setSelectedRows] = useState(new Set());
  const [pendingUpdates, setPendingUpdates] = useState(new Map()); // Track pending cell updates
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [applyingGhana, setApplyingGhana] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isExpanded) return;
    const onKey = (e) => {
      if (e.key === "Escape") setIsExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isExpanded]);

  // Hidden for now — API still available if we re-enable later
  const showGhanaPack = false;

  const applyGhanaSegments = async () => {
    if (
      !window.confirm(
        "Replace this table’s rows with Ghana TV dayparts (Premium, M1–M4) and Mon–Fri / Sat–Sun times? Existing rates in these rows will be cleared."
      )
    ) {
      return;
    }
    setApplyingGhana(true);
    try {
      const response = await fetch(
        `/api/media-agency/rate-cards/tables/${table.id}/apply-ghana-segments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "full" }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to apply Ghana segments");
      }
      toast.success(`Applied Premium / M1–M4 (${data.applied} rows)`);
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.message || "Failed to apply Ghana segments");
    } finally {
      setApplyingGhana(false);
    }
  };

  const tableCurrency = getTableCurrency({ columns });
  const currencyColumns = columns.filter((c) => c.dataType === "CURRENCY");

  const openColumnEditor = (column) => {
    const opts = Array.isArray(column?.config?.options)
      ? column.config.options.map((opt, idx) => {
          const value = String(opt ?? "").trim();
          return {
            id: `${column.id}-opt-${idx}-${value || "empty"}`,
            original: value,
            value,
          };
        })
      : [];
    setEditingColumnOptions(opts);
    setShowColumnAdvanced(false);
    setEditingColumn({ ...column });
  };

  const closeColumnEditor = () => {
    setEditingColumn(null);
    setEditingColumnOptions([]);
    setSavingColumn(false);
    setShowColumnAdvanced(false);
  };

  /** Apply one currency to every CURRENCY column (secs / rate columns). */
  const handleTableCurrencyChange = async (code) => {
    if (!code || savingCurrency) return;
    const patch = currencyConfigPatch(code);
    if (patch.currencyCode === tableCurrency.code && currencyColumns.length > 0) {
      return;
    }
    if (currencyColumns.length === 0) {
      toast.error("Add a currency column first");
      return;
    }

    setSavingCurrency(true);
    try {
      const results = await Promise.all(
        currencyColumns.map(async (column) => {
          const prevConfig =
            column.config && typeof column.config === "object" && !Array.isArray(column.config)
              ? column.config
              : {};
          const response = await fetch(
            `/api/media-agency/rate-cards/tables/columns/${column.id}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                config: { ...prevConfig, ...patch },
              }),
            }
          );
          return response.json();
        })
      );

      if (results.some((r) => !r?.success)) {
        toast.error("Could not update currency on all columns");
        if (onUpdate) onUpdate();
        return;
      }

      setColumns((prev) =>
        prev.map((col) => {
          if (col.dataType !== "CURRENCY") return col;
          const prevConfig =
            col.config && typeof col.config === "object" && !Array.isArray(col.config)
              ? col.config
              : {};
          return {
            ...col,
            config: { ...prevConfig, ...patch },
          };
        })
      );
      toast.success(`Currency set to ${patch.currencyCode} (${patch.currencySymbol})`);
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error("Error updating table currency:", error);
      toast.error("Failed to update currency");
    } finally {
      setSavingCurrency(false);
    }
  };

  const handleSaveColumn = async () => {
    if (!editingColumn) return;
    try {
      setSavingColumn(true);

      const prevConfig =
        editingColumn.config &&
        typeof editingColumn.config === "object" &&
        !Array.isArray(editingColumn.config)
          ? editingColumn.config
          : {};

      let config = { ...prevConfig };
      let optionRenames = [];

      if (editingColumn.dataType === "DROPDOWN") {
        const cleaned = editingColumnOptions
          .map((o) => ({
            ...o,
            value: String(o.value || "").trim(),
          }))
          .filter((o) => o.value.length > 0);

        const values = cleaned.map((o) => o.value);
        const unique = new Set(values);
        if (unique.size !== values.length) {
          toast.error("Option names must be unique");
          setSavingColumn(false);
          return;
        }

        optionRenames = cleaned
          .filter((o) => o.original && o.value && o.original !== o.value)
          .map((o) => ({ from: o.original, to: o.value }));

        config = {
          ...prevConfig,
          options: values,
        };
      }

      if (editingColumn.dataType === "CURRENCY") {
        const currency = getColumnCurrency(editingColumn);
        config = {
          ...(config || prevConfig),
          ...currencyConfigPatch(currency.code),
        };
      }

      const response = await fetch(
        `/api/media-agency/rate-cards/tables/columns/${editingColumn.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editingColumn.name,
            dataType: editingColumn.dataType,
            isVisibleOnFrontend: editingColumn.isVisibleOnFrontend,
            isRequiredForBooking: editingColumn.isRequiredForBooking,
            config,
            optionRenames,
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        toast.success(
          data.renamed > 0
            ? `Saved · ${data.renamed} label${data.renamed === 1 ? "" : "s"} updated on the rate card`
            : "Saved"
        );
        closeColumnEditor();
        if (onUpdate) onUpdate();
      } else {
        toast.error(data.error || "Failed to update column");
      }
    } catch (error) {
      console.error("Error updating column:", error);
      toast.error("Failed to update column");
    } finally {
      setSavingColumn(false);
    }
  };

  const handleDeleteColumn = async () => {
    if (!editingColumn) return;
    if (
      !confirm(
        "Delete this column? All cell data in this column will be lost."
      )
    ) {
      return;
    }

    try {
      setSavingColumn(true);
      const response = await fetch(
        `/api/media-agency/rate-cards/tables/columns/${editingColumn.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (data.success) {
        toast.success("Column deleted");
        closeColumnEditor();
        if (onUpdate) onUpdate();
      } else {
        toast.error(data.error || "Failed to delete column");
      }
    } catch (error) {
      console.error("Error deleting column:", error);
      toast.error("Failed to delete column");
    } finally {
      setSavingColumn(false);
    }
  };

  // Existing time-class tables: add Time range / Programs / Impressions if missing
  const needsTimeRangeColumn = table
    ? tableNeedsTimeRangeColumn(table.columns || [])
    : false;
  const needsProgramsColumn = table
    ? tableNeedsProgramsColumn(table.columns || [])
    : false;
  const needsImpressionsColumn = table
    ? tableNeedsImpressionsColumn(table.columns || [])
    : false;

  useEffect(() => {
    if (!table?.id) return;
    if (
      !needsTimeRangeColumn &&
      !needsProgramsColumn &&
      !needsImpressionsColumn
    ) {
      return;
    }

    const cols = table.columns || [];
    const tableId = table.id;
    const timeRangeLock = `${tableId}:time-range`;
    const programsLock = `${tableId}:programs`;
    const impressionsLock = `${tableId}:impressions`;

    (async () => {
      let needRefresh = false;
      try {
        if (needsTimeRangeColumn && !ensureColumnInFlight.has(timeRangeLock)) {
          ensureColumnInFlight.add(timeRangeLock);
          try {
            const displayOrder = nextTimeRangeDisplayOrder(cols);
            const response = await fetch(
              `/api/media-agency/rate-cards/tables/${tableId}/columns`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...TIME_RANGE_COLUMN_PAYLOAD,
                  seedTimeRangesFromTimeClass: true,
                  ...(displayOrder != null ? { displayOrder } : {}),
                }),
              }
            );
            const data = await response.json();
            if (data.success) needRefresh = true;
          } finally {
            ensureColumnInFlight.delete(timeRangeLock);
          }
        }

        if (needsProgramsColumn && !ensureColumnInFlight.has(programsLock)) {
          ensureColumnInFlight.add(programsLock);
          try {
            const response = await fetch(
              `/api/media-agency/rate-cards/tables/${tableId}/columns`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(PROGRAMS_COLUMN_PAYLOAD),
              }
            );
            const data = await response.json();
            if (data.success) needRefresh = true;
          } finally {
            ensureColumnInFlight.delete(programsLock);
          }
        }

        if (needsImpressionsColumn && !ensureColumnInFlight.has(impressionsLock)) {
          ensureColumnInFlight.add(impressionsLock);
          try {
            const displayOrder = nextImpressionsDisplayOrder(cols);
            const response = await fetch(
              `/api/media-agency/rate-cards/tables/${tableId}/columns`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...IMPRESSIONS_COLUMN_PAYLOAD,
                  ...(displayOrder != null ? { displayOrder } : {}),
                }),
              }
            );
            const data = await response.json();
            if (data.success) needRefresh = true;
          } finally {
            ensureColumnInFlight.delete(impressionsLock);
          }
        }

        if (needRefresh) onUpdate?.();
      } catch (error) {
        console.error("Error ensuring slot guidance columns:", error);
        ensureColumnInFlight.delete(timeRangeLock);
        ensureColumnInFlight.delete(programsLock);
        ensureColumnInFlight.delete(impressionsLock);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when missing columns change
  }, [
    table?.id,
    needsTimeRangeColumn,
    needsProgramsColumn,
    needsImpressionsColumn,
  ]);

  useEffect(() => {
    if (table) {
      setColumns(table.columns || []);
      // Update rows from server, but preserve any local optimistic updates
      setRows((currentRows) => {
        const serverRows = table.rows || [];
        if (currentRows.length === 0) {
          return serverRows;
        }
        
        // Merge server data with current rows, preserving optimistic cell updates
        return serverRows.map((serverRow) => {
          const currentRow = currentRows.find((r) => r.id === serverRow.id);
          if (!currentRow) {
            return serverRow;
          }
          
          // Merge cells: prefer current cell values if they exist
          // This preserves optimistic updates until server confirms them
          const serverCellMap = new Map((serverRow.cells || []).map((c) => [c.columnId, c]));
          const currentCellMap = new Map((currentRow.cells || []).map((c) => [c.columnId, c]));
          
          // Build merged cells: prefer current over server for the same column
          const mergedCells = [];
          const processedColumnIds = new Set();
          
          // First, add all current cells (optimistic updates take priority)
          // This ensures typed content persists even when server data refreshes
          currentCellMap.forEach((currentCell, columnId) => {
            const updateKey = `${serverRow.id}-${columnId}`;
            // If there's a pending update for this cell, ALWAYS use that value
            if (pendingUpdates.has(updateKey)) {
              const pendingValue = pendingUpdates.get(updateKey);
              mergedCells.push({ 
                ...currentCell, 
                value: pendingValue,
                columnId: columnId 
              });
            } else {
              // Prefer current cell value if it's non-empty
              // This handles the case where we've updated locally but it's not pending anymore
              if (currentCell.value !== null && currentCell.value !== undefined && String(currentCell.value).trim() !== "") {
                mergedCells.push(currentCell);
              } else {
                // Use server cell if it has a value, otherwise keep current (even if empty)
                const serverCell = serverCellMap.get(columnId);
                if (serverCell && serverCell.value) {
                  mergedCells.push(serverCell);
                } else {
                  mergedCells.push(currentCell);
                }
              }
            }
            processedColumnIds.add(columnId);
          });
          
          // Then, add server cells that don't exist in current (new cells from server)
          serverCellMap.forEach((serverCell, columnId) => {
            if (!processedColumnIds.has(columnId)) {
              mergedCells.push(serverCell);
            }
          });
          
          return {
            ...serverRow,
            cells: mergedCells,
          };
        });
      });
    }
  }, [table, pendingUpdates]);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingCell]);

  const handleAddColumn = async () => {
    if (!newColumnName.trim()) {
      toast.error("Column name is required");
      return;
    }

    // Build config for dropdown / currency columns
    let config = null;
    if (newColumnType === "DROPDOWN" && newColumnOptions.trim()) {
      const options = newColumnOptions
        .split(",")
        .map((opt) => opt.trim())
        .filter((opt) => opt.length > 0);
      if (options.length > 0) {
        config = { options };
      }
    } else if (newColumnType === "CURRENCY") {
      config = currencyConfigPatch(tableCurrency.code);
    }

    try {
      const response = await fetch(`/api/media-agency/rate-cards/tables/${table.id}/columns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newColumnName,
          dataType: newColumnType,
          isVisibleOnFrontend: true,
          isRequiredForBooking: false,
          config,
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("Column added");
        setNewColumnName("");
        setNewColumnType("TEXT");
        setNewColumnOptions("");
        setShowAddColumn(false);
        if (onUpdate) onUpdate();
      } else {
        toast.error(data.error || "Failed to add column");
      }
    } catch (error) {
      console.error("Error adding column:", error);
      toast.error("Failed to add column");
    }
  };

  const handleAddRow = async () => {
    try {
      const response = await fetch(`/api/media-agency/rate-cards/tables/${table.id}/rows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isBookable: true,
          cells: columns.map((col) => ({
            columnId: col.id,
            value: "",
          })),
        }),
      });

      const data = await response.json();
      if (data.success) {
        // Optimistically add the row to local state immediately
        // This ensures the row is visible right away
        setRows((currentRows) => {
          const newRow = {
            ...data.row,
            cells: data.row.cells || columns.map((col) => ({
              columnId: col.id,
              value: "",
            })),
          };
          return [...currentRows, newRow];
        });
        
        toast.success("Row added");
        // Refresh after a delay to sync with server
        if (onUpdate) {
          setTimeout(() => {
            onUpdate();
          }, 500);
        }
      } else {
        toast.error(data.error || "Failed to add row");
      }
    } catch (error) {
      console.error("Error adding row:", error);
      toast.error("Failed to add row");
    }
  };

  const handleDuplicateColumn = async (sourceColumn) => {
    try {
      const baseName = String(sourceColumn.name || "Column").trim() || "Column";
      const copyName = baseName.endsWith(" copy")
        ? `${baseName} 2`
        : `${baseName} copy`;

      const createRes = await fetch(
        `/api/media-agency/rate-cards/tables/${table.id}/columns`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: copyName,
            dataType: sourceColumn.dataType,
            isVisibleOnFrontend: sourceColumn.isVisibleOnFrontend !== false,
            isRequiredForBooking: Boolean(sourceColumn.isRequiredForBooking),
            config: sourceColumn.config || null,
          }),
        }
      );
      const createData = await createRes.json();
      if (!createRes.ok || !createData.success) {
        throw new Error(createData.error || "Failed to duplicate column");
      }

      const newColumn = createData.column;

      // Copy cell values from the source column into the new column
      await Promise.all(
        rows.map(async (row) => {
          const sourceCell = row.cells?.find(
            (c) => c.columnId === sourceColumn.id
          );
          const value = sourceCell?.value ?? "";
          if (value === "" || value == null) return;

          await fetch(
            `/api/media-agency/rate-cards/tables/rows/${row.id}/cells`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                cells: [{ columnId: newColumn.id, value }],
              }),
            }
          );
        })
      );

      toast.success(
        `Duplicated “${baseName}” — rename it (e.g. Rate per 60s)`
      );
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error("Error duplicating column:", error);
      toast.error(error.message || "Failed to duplicate column");
    }
  };

  const handleCellUpdate = async (rowId, columnId, value) => {
    const finalValue = value || "";
    const updateKey = `${rowId}-${columnId}`;

    try {
      const response = await fetch(
        `/api/media-agency/rate-cards/tables/rows/${rowId}/cells`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cells: [{ columnId, value: finalValue }],
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        // Update local state with server response to ensure consistency
        // But preserve the value we just saved
        setRows((currentRows) => {
          return currentRows.map((r) => {
            if (r.id === rowId) {
              const existingCells = r.cells || [];
              const cellIndex = existingCells.findIndex((c) => c.columnId === columnId);
              
              // Always use the value we just saved, not server response
              // Server response might be stale or missing
              const updatedCells = cellIndex >= 0
                ? existingCells.map((c) =>
                    c.columnId === columnId 
                      ? { ...c, value: finalValue } 
                      : c
                  )
                : [...existingCells, { columnId, value: finalValue }];
              
              return {
                ...r,
                cells: updatedCells,
              };
            }
            return r;
          });
        });
        
        // Keep pending update for a while to ensure it persists through any refreshes
        // Remove after a delay
        setTimeout(() => {
          setPendingUpdates((prev) => {
            const next = new Map(prev);
            next.delete(updateKey);
            return next;
          });
        }, 3000);
        
        // Don't refresh immediately - the optimistic update is already in local state
        // Only refresh after a long delay to sync with server, and only if no pending updates
        // This prevents the refresh from overwriting what the user just typed
        if (onUpdate) {
          setTimeout(() => {
            setPendingUpdates((currentPending) => {
              // Only refresh if this specific update is no longer pending
              // This ensures we don't overwrite the user's input
              if (!currentPending.has(updateKey)) {
                onUpdate();
              }
              return currentPending;
            });
          }, 2000);
        }
      } else {
        // Remove from pending on error
        setPendingUpdates((prev) => {
          const next = new Map(prev);
          next.delete(updateKey);
          return next;
        });
        toast.error(data.error || "Failed to update cell");
        // Refresh on error to get correct state
        if (onUpdate) onUpdate();
      }
    } catch (error) {
      // Remove from pending on error
      setPendingUpdates((prev) => {
        const next = new Map(prev);
        next.delete(updateKey);
        return next;
      });
      console.error("Error updating cell:", error);
      toast.error("Failed to update cell");
      // Refresh on error to get correct state
      if (onUpdate) onUpdate();
    }
  };

  const handleDeleteSelectedRows = async () => {
    if (selectedRows.size === 0) return;

    const count = selectedRows.size;
    if (
      !confirm(
        `Are you sure you want to delete ${count} row${count > 1 ? "s" : ""}? This action cannot be undone.`
      )
    ) {
      return;
    }

    const rowIds = Array.from(selectedRows);
    let successCount = 0;
    let errorCount = 0;
    const errors = [];

    for (const rowId of rowIds) {
      try {
        const response = await fetch(
          `/api/media-agency/rate-cards/tables/rows/${rowId}`,
          {
            method: "DELETE",
          }
        );

        const data = await response.json();
        if (data.success) {
          successCount++;
        } else {
          errorCount++;
          if (data.bookingsCount) {
            errors.push(`Row has ${data.bookingsCount} booking(s)`);
          } else {
            errors.push(data.error || "Failed to delete");
          }
        }
      } catch (error) {
        errorCount++;
        errors.push("Network error");
      }
    }

    if (successCount > 0) {
      toast.success(`${successCount} row${successCount > 1 ? "s" : ""} deleted`);
    }
    if (errorCount > 0) {
      toast.error(
        `Failed to delete ${errorCount} row${errorCount > 1 ? "s" : ""}. ${errors.join(", ")}`
      );
    }

    setSelectedRows(new Set());
    if (onUpdate) onUpdate();
  };

  const handleToggleRowBookable = async (rowId, isBookable) => {
    try {
      const response = await fetch(`/api/media-agency/rate-cards/tables/${table.id}/rows`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: [{ id: rowId, isBookable: !isBookable }],
        }),
      });

      const data = await response.json();
      if (data.success) {
        if (onUpdate) onUpdate();
      }
    } catch (error) {
      console.error("Error updating row:", error);
      toast.error("Failed to update row");
    }
  };

  const getCellValue = (row, columnId) => {
    // Check pending updates first (most recent)
    const updateKey = `${row.id}-${columnId}`;
    if (pendingUpdates.has(updateKey)) {
      return pendingUpdates.get(updateKey);
    }
    
    // Then try to get from the row passed in
    const cell = row.cells?.find((c) => c.columnId === columnId);
    if (cell?.value !== undefined && cell?.value !== null) {
      return cell.value;
    }
    // Fallback to empty string
    return "";
  };

  const renderCell = (row, column) => {
    // Always get the latest value from current state, not just the row prop
    // This ensures we see optimistic updates even if the row prop is stale
    const latestRow = rows.find((r) => r.id === row.id) || row;
    const value = getCellValue(latestRow, column.id);
    const cellKey = `${row.id}-${column.id}`;
    const isEditing = editingCell === cellKey;

    const startEditing = () => {
      setEditingCell(cellKey);
      setEditingCellValue(value || "");
    };

    const handleSave = async (newValue) => {
      const finalValue = newValue !== null && newValue !== undefined ? String(newValue) : "";
      
      // Always update local state immediately (optimistic update) BEFORE clearing editing state
      // This ensures the value is visible when we switch from edit to display mode
      setRows((currentRows) => {
        return currentRows.map((r) => {
          if (r.id === row.id) {
            const existingCells = r.cells || [];
            const cellIndex = existingCells.findIndex((c) => c.columnId === column.id);
            const updatedCells = cellIndex >= 0
              ? existingCells.map((c) =>
                  c.columnId === column.id ? { ...c, value: finalValue } : c
                )
              : [...existingCells, { columnId: column.id, value: finalValue }];
            
            return {
              ...r,
              cells: updatedCells,
            };
          }
          return r;
        });
      });
      
      // Mark as pending update BEFORE clearing editing state
      const updateKey = `${row.id}-${column.id}`;
      setPendingUpdates((prev) => new Map(prev).set(updateKey, finalValue));
      
      // Clear editing state - the value is already in rows state
      setEditingCell(null);
      setEditingCellValue("");
      
      // Always save to server, even if value appears unchanged
      // This ensures new rows get their cells properly saved
      handleCellUpdate(row.id, column.id, finalValue);
    };

    const handleCancel = () => {
      setEditingCell(null);
      setEditingCellValue("");
    };

    // Time range: compact cell + floating picker (never expands the column)
    if (isTimeRangeColumn(column)) {
      return (
        <TimeRangeCell
          value={value || ""}
          emptyHint={getColumnEmptyHint(column) || "Choose time range"}
          isEditing={isEditing}
          onStartEdit={startEditing}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      );
    }

    // Render based on column type
    if (isEditing) {
      switch (column.dataType) {
      case "BOOLEAN":
        const boolValue = editingCellValue !== null && editingCellValue !== undefined
          ? editingCellValue === "true"
          : (value === "true");
        return (
          <div className="px-3 py-2 min-h-[36px] flex items-center gap-2">
            <Switch
              checked={boolValue}
              onCheckedChange={async (checked) => {
                setEditingCellValue(checked.toString());
                await handleSave(checked.toString());
              }}
              size="sm"
            />
          </div>
        );

      case "DROPDOWN":
        const options = column.config?.options || [];
        const currentDropdownValue = editingCellValue !== null && editingCellValue !== undefined 
          ? editingCellValue 
          : (value || "");
        return (
          <Select
            value={currentDropdownValue}
            onValueChange={async (selectedValue) => {
              setEditingCellValue(selectedValue);
              await handleSave(selectedValue);
            }}
            onOpenChange={(open) => {
              if (!open) {
                // If dropdown closes without selection, keep current value
                if (editingCellValue === null || editingCellValue === undefined) {
                  handleCancel();
                }
              }
            }}
          >
            <SelectTrigger className="h-auto border-0 shadow-none focus:ring-0 px-3 py-2 min-h-[36px]">
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt, idx) => {
                const colorClass = getDropdownColor(idx);
                return (
                  <SelectItem key={idx} value={opt}>
                    <Badge variant="outline" className={`${colorClass} border`}>
                      {opt}
                    </Badge>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        );

      case "NOTES": {
        const notesValue = isEditing
          ? editingCellValue !== null && editingCellValue !== undefined
            ? editingCellValue
            : value || ""
          : value || "";
        const notesPlaceholder =
          column.config?.placeholder ||
          (column.config?.role === "programs"
            ? "One program per line, or comma-separated"
            : "Notes…");
        return (
          <Textarea
            ref={inputRef}
            value={notesValue}
            onChange={(e) => setEditingCellValue(e.target.value)}
            onBlur={async (e) => {
              await handleSave(e.target.value || "");
            }}
            onKeyDown={async (e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                handleCancel();
              } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                await handleSave(e.currentTarget.value || "");
              }
            }}
            rows={3}
            placeholder={notesPlaceholder}
            className="min-h-[4.5rem] resize-y border-0 shadow-none focus-visible:ring-0 px-3 py-2 text-sm"
          />
        );
      }

        default: {
          // Always use editingCellValue if we're editing, otherwise use the current value
          const inputValue = isEditing 
            ? (editingCellValue !== null && editingCellValue !== undefined ? editingCellValue : (value || ""))
            : (value || "");
          const currencyPrefix =
            column.dataType === "CURRENCY"
              ? getColumnCurrency(column).symbol
              : null;
          const numberInput = (
            <Input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => {
                const newValue = e.target.value;
                setEditingCellValue(newValue);
              }}
              onBlur={async (e) => {
                // Use the current input value, not state (which might be stale)
                const currentValue = e.target.value || "";
                await handleSave(currentValue);
              }}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const currentValue = e.currentTarget.value || "";
                  await handleSave(currentValue);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  handleCancel();
                } else if (e.key === "Tab") {
                  e.preventDefault();
                  const currentValue = e.currentTarget.value || "";
                  await handleSave(currentValue);
                  // Move to next cell
                  const currentColIndex = columns.findIndex((c) => c.id === column.id);
                  if (currentColIndex < columns.length - 1) {
                    const nextCol = columns[currentColIndex + 1];
                    const nextRow = rows.find((r) => r.id === row.id) || row;
                    setEditingCell(`${row.id}-${nextCol.id}`);
                    setEditingCellValue(getCellValue(nextRow, nextCol.id) || "");
                  }
                }
              }}
              className="h-auto border-0 shadow-none focus-visible:ring-0 px-3 py-2 min-h-[36px] text-sm"
              type={column.dataType === "NUMBER" || column.dataType === "CURRENCY" ? "number" : "text"}
              placeholder={getColumnEmptyHint(column) || ""}
            />
          );
          if (currencyPrefix) {
            return (
              <div className="flex min-h-[36px] items-center gap-1 px-2">
                <span className="shrink-0 text-sm font-medium text-muted-foreground">
                  {currencyPrefix}
                </span>
                <div className="min-w-0 flex-1">{numberInput}</div>
              </div>
            );
          }
          return numberInput;
        }
      }
    }

    // Display mode - no borders, clean look
    // Check if value is truly empty (not just whitespace or empty string)
    const isEmpty = !value || (typeof value === 'string' && value.trim() === '');
    if (isEmpty) {
      const emptyHint = getColumnEmptyHint(column) || "—";
      return (
        <div
          className="px-3 py-2 min-h-[36px] flex items-center text-muted-foreground/50 text-sm cursor-text hover:bg-muted/30 rounded"
          onClick={startEditing}
        >
          <span className="opacity-30">{emptyHint}</span>
        </div>
      );
    }

    switch (column.dataType) {
      case "BOOLEAN":
        return (
          <div
            className="px-3 py-2 min-h-[36px] flex items-center cursor-text hover:bg-muted/30 rounded"
            onClick={startEditing}
          >
            <Switch checked={value === "true"} disabled size="sm" />
          </div>
        );

      case "DROPDOWN":
        const options = column.config?.options || [];
        const optionIndex = options.indexOf(value);
        const colorClass = getDropdownColor(optionIndex);
        return (
          <div
            className="px-3 py-2 min-h-[36px] flex items-center cursor-text hover:bg-muted/30 rounded"
            onClick={startEditing}
          >
            <Badge
              variant="outline"
              className={`${colorClass} border px-2 py-0.5 text-xs font-medium`}
            >
              {value}
            </Badge>
          </div>
        );

      case "CURRENCY":
        const numValue = parseFloat(value);
        return (
          <div
            className="px-3 py-2 min-h-[36px] flex items-center cursor-text hover:bg-muted/30 rounded text-sm"
            onClick={startEditing}
          >
            {!isNaN(numValue)
              ? formatSmartTableMoney(numValue, column)
              : value}
          </div>
        );

      case "NUMBER":
        const num = parseFloat(value);
        return (
          <div
            className="px-3 py-2 min-h-[36px] flex items-center cursor-text hover:bg-muted/30 rounded text-sm"
            onClick={startEditing}
          >
            {!isNaN(num) ? num.toLocaleString() : value}
          </div>
        );

      case "NOTES":
        return (
          <div
            className="px-3 py-2 min-h-[36px] cursor-text whitespace-pre-wrap break-words rounded text-sm hover:bg-muted/30"
            onClick={startEditing}
          >
            {value}
          </div>
        );

      default:
        return (
          <div
            className="px-3 py-2 min-h-[36px] flex items-center cursor-text hover:bg-muted/30 rounded text-sm"
            onClick={startEditing}
          >
            {value}
          </div>
        );
    }
  };

  if (!table) return null;

  const editor = (
      <div
        className={cn(
          "w-full overflow-hidden rounded-lg border bg-background",
          isExpanded &&
            "flex h-full min-h-0 flex-col rounded-2xl border-slate-200 bg-white"
        )}
      >
      {/* Table Header Toolbar */}
      <div className="flex shrink-0 items-center justify-between border-b bg-muted/20 px-4 py-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" disabled title="Coming soon">
            <Filter className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" disabled title="Coming soon">
            <ArrowUpDown className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" disabled title="Coming soon">
            <Search className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title={isExpanded ? "Exit full view (Esc)" : "Expand table"}
            aria-label={isExpanded ? "Exit full view" : "Expand table"}
            aria-pressed={isExpanded}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsExpanded((v) => !v);
            }}
          >
            {isExpanded ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
          {/* Bulk Actions */}
          {selectedRows.size > 0 && (
            <div className="flex items-center gap-2 ml-4 pl-4 border-l">
              <span className="text-xs text-muted-foreground">
                {selectedRows.size} row{selectedRows.size > 1 ? "s" : ""} selected
              </span>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteSelectedRows}
                className="h-8"
              >
                <Trash2 className="h-3 w-3 mr-1" />
                Delete Rows
              </Button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {currencyColumns.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden text-xs text-muted-foreground sm:inline">
                Currency
              </span>
              <Select
                value={tableCurrency.code}
                onValueChange={handleTableCurrencyChange}
                disabled={savingCurrency}
              >
                <SelectTrigger className="h-8 w-[118px] border-slate-200 bg-white text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SMART_TABLE_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      <span className="flex items-center gap-2">
                        <span className="w-5 font-semibold tabular-nums">
                          {c.symbol}
                        </span>
                        <span>{c.code}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={async () => {
              if (!confirm("Are you sure you want to delete this table? All columns, rows, and data will be lost.")) return;
              try {
                const response = await fetch(`/api/media-agency/rate-cards/tables/${table.id}`, {
                  method: "DELETE",
                });
                const data = await response.json();
                if (data.success) {
                  toast.success("Table deleted");
                  onUpdate?.();
                } else {
                  toast.error(data.error || "Failed to delete table");
                }
              } catch (error) {
                console.error("Error deleting table:", error);
                toast.error("Failed to delete table");
              }
            }}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Delete Table
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setShowAddColumn(true)}>
                Add Column
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Column Settings Dialog */}
      {editingColumn && (() => {
        const role = editingColumn.config?.role;
        const isTimeClass = role === "time_class";
        const isDayBand = role === "day_band";
        const isDropdown = editingColumn.dataType === "DROPDOWN";
        const renameCount = editingColumnOptions.filter(
          (o) =>
            o.original &&
            String(o.value || "").trim() &&
            o.original !== String(o.value || "").trim()
        ).length;
        const HeaderIcon = isTimeClass ? Clock : isDayBand ? Layers : List;
        const fieldClass =
          "h-10 rounded-xl border-slate-200 bg-white text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:border-[#0055ff] focus-visible:ring-[#0055ff]/20";

        return (
          <Dialog
            open={!!editingColumn}
            onOpenChange={(open) => {
              if (!open) closeColumnEditor();
            }}
          >
            <DialogContent className="max-h-[90vh] gap-0 overflow-hidden border-slate-200 bg-white p-0 text-slate-950 shadow-2xl shadow-slate-900/10 sm:max-w-md [&>button]:right-4 [&>button]:top-4 [&>button]:rounded-full [&>button]:text-slate-500 [&>button]:hover:bg-slate-100 [&>button]:hover:text-slate-900">
              <DialogHeader className="space-y-3 border-b border-slate-100 px-6 pb-5 pt-6 text-left">
                <div className="flex items-start gap-3 pr-8">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#eef2ff] text-[#0055ff]">
                    <HeaderIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <DialogTitle className="text-xl font-semibold tracking-tight text-slate-950">
                      {isTimeClass
                        ? "Edit segments"
                        : isDayBand
                          ? "Edit day bands"
                          : `Edit column`}
                    </DialogTitle>
                    <DialogDescription className="text-sm leading-relaxed text-slate-500">
                      {isTimeClass
                        ? "Names buyers see on your public rate card — start with Prime, then add Morning, Drive, etc."
                        : isDayBand
                          ? "Labels for weekday vs weekend pricing."
                          : "Update how this column appears and what values it accepts."}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="max-h-[min(60vh,520px)] space-y-5 overflow-y-auto px-6 py-5">
                {isDropdown && (
                  <div className="space-y-3">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-700">
                          {isTimeClass
                            ? "Segment names"
                            : isDayBand
                              ? "Day bands"
                              : "Options"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {editingColumnOptions.length}{" "}
                          {editingColumnOptions.length === 1
                            ? "name"
                            : "names"}
                          {renameCount > 0
                            ? ` · ${renameCount} renaming`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
                      {editingColumnOptions.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500">
                          No names yet. Add what buyers should pick from.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-200">
                          {editingColumnOptions.map((opt, idx) => {
                            const trimmed = String(opt.value || "").trim();
                            const renamed =
                              opt.original &&
                              trimmed &&
                              opt.original !== trimmed;
                            return (
                              <li
                                key={opt.id}
                                className="flex items-center gap-2.5 bg-white px-3 py-2.5"
                              >
                                <span
                                  className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg border px-1.5 text-[11px] font-semibold ${getDropdownColor(idx)}`}
                                >
                                  {idx + 1}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <Input
                                    value={opt.value}
                                    onChange={(e) => {
                                      const next = [...editingColumnOptions];
                                      next[idx] = {
                                        ...opt,
                                        value: e.target.value,
                                      };
                                      setEditingColumnOptions(next);
                                    }}
                                    placeholder={
                                      isTimeClass
                                        ? "e.g. Prime Time"
                                        : "Option name"
                                    }
                                    className="h-9 rounded-lg border-slate-200 bg-white shadow-none focus-visible:border-[#0055ff] focus-visible:ring-[#0055ff]/20"
                                    autoFocus={idx === 0 && isTimeClass}
                                  />
                                  {renamed && (
                                    <p className="truncate px-0.5 text-[11px] text-slate-400">
                                      Was “{opt.original}”
                                    </p>
                                  )}
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 shrink-0 rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  onClick={() =>
                                    setEditingColumnOptions((prev) =>
                                      prev.filter((o) => o.id !== opt.id)
                                    )
                                  }
                                  aria-label="Remove"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      <div className="border-t border-slate-200 bg-slate-50 px-3 py-2.5">
                        <button
                          type="button"
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:border-[#0055ff]/40 hover:bg-[#eef2ff]/50 hover:text-[#0055ff]"
                          onClick={() =>
                            setEditingColumnOptions((prev) => [
                              ...prev,
                              {
                                id: `new-${Date.now()}-${prev.length}`,
                                original: "",
                                value: "",
                              },
                            ])
                          }
                        >
                          <Plus className="h-4 w-4" />
                          Add{" "}
                          {isTimeClass
                            ? "segment"
                            : isDayBand
                              ? "day band"
                              : "option"}
                        </button>
                      </div>
                    </div>

                    {isTimeClass && (
                      <p className="text-xs leading-relaxed text-slate-500">
                        Saving renames every matching row and updates public
                        filters automatically.
                      </p>
                    )}
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 bg-white px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                    onClick={() => setShowColumnAdvanced((v) => !v)}
                    aria-expanded={showColumnAdvanced}
                  >
                    <span>Column settings</span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        showColumnAdvanced ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {showColumnAdvanced && (
                    <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">
                          Column name
                        </Label>
                        <Input
                          value={editingColumn.name}
                          onChange={(e) =>
                            setEditingColumn({
                              ...editingColumn,
                              name: e.target.value,
                            })
                          }
                          className={fieldClass}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">
                          Data type
                        </Label>
                        <Select
                          value={editingColumn.dataType}
                          onValueChange={(value) =>
                            setEditingColumn({
                              ...editingColumn,
                              dataType: value,
                            })
                          }
                        >
                          <SelectTrigger className={fieldClass}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="z-[110]">
                            {COLUMN_DATA_TYPES.map((type) => {
                              const Icon = type.icon;
                              return (
                                <SelectItem key={type.value} value={type.value}>
                                  <div className="flex items-center gap-2">
                                    <Icon className="h-4 w-4" />
                                    {type.label}
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                      {editingColumn.dataType === "CURRENCY" ? (
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-slate-700">
                            Currency symbol
                          </Label>
                          <Select
                            value={getColumnCurrency(editingColumn).code}
                            onValueChange={(code) => {
                              const prevConfig =
                                editingColumn.config &&
                                typeof editingColumn.config === "object" &&
                                !Array.isArray(editingColumn.config)
                                  ? editingColumn.config
                                  : {};
                              setEditingColumn({
                                ...editingColumn,
                                config: {
                                  ...prevConfig,
                                  ...currencyConfigPatch(code),
                                },
                              });
                            }}
                          >
                            <SelectTrigger className={fieldClass}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="z-[110]">
                              {SMART_TABLE_CURRENCIES.map((c) => (
                                <SelectItem key={c.code} value={c.code}>
                                  <span className="flex items-center gap-2">
                                    <span className="w-5 font-semibold">
                                      {c.symbol}
                                    </span>
                                    {c.label}
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-slate-500">
                            Shown on secs / rate column headers and cell amounts
                          </p>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-slate-800">
                            Visible to buyers
                          </p>
                          <p className="text-xs text-slate-500">
                            Show this column on the public rate card
                          </p>
                        </div>
                        <Switch
                          checked={editingColumn.isVisibleOnFrontend}
                          onCheckedChange={(checked) =>
                            setEditingColumn({
                              ...editingColumn,
                              isVisibleOnFrontend: checked,
                            })
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-slate-800">
                            Required for booking
                          </p>
                          <p className="text-xs text-slate-500">
                            Buyers must pick a value before checkout
                          </p>
                        </div>
                        <Switch
                          checked={editingColumn.isRequiredForBooking}
                          onCheckedChange={(checked) =>
                            setEditingColumn({
                              ...editingColumn,
                              isRequiredForBooking: checked,
                            })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-slate-100 bg-white px-6 py-4">
                <button
                  type="button"
                  disabled={savingColumn}
                  onClick={handleDeleteColumn}
                  className="mr-auto text-sm font-medium text-rose-600 transition hover:text-rose-700 disabled:opacity-50"
                >
                  Delete column
                </button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingColumn}
                  onClick={closeColumnEditor}
                  className="h-10 rounded-full border-slate-200 bg-white px-5 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={savingColumn}
                  onClick={handleSaveColumn}
                  className="h-10 rounded-full bg-[#0055ff] px-5 text-white hover:bg-[#0046d4]"
                >
                  {savingColumn ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Table */}
      <div
        className={cn(
          "overflow-x-auto",
          isExpanded && "min-h-0 flex-1 overflow-y-auto"
        )}
      >
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b bg-muted/10">
              {/* Checkbox column */}
              <th className="w-14 pl-3 pr-1">
                <div className="flex h-10 items-center justify-center">
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer rounded border-gray-300"
                    checked={selectedRows.size === rows.length && rows.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedRows(new Set(rows.map((r) => r.id)));
                      } else {
                        setSelectedRows(new Set());
                      }
                    }}
                    title="Select all rows"
                  />
                </div>
              </th>
              {columns.map((column) => {
                const Icon = getColumnIcon(column.dataType);
                return (
                  <th
                    key={column.id}
                    className="px-3 py-2 text-left text-xs font-medium text-muted-foreground min-w-[150px]"
                  >
                    <div className="flex items-center gap-2 group">
                      {column.dataType === "CURRENCY" ? (
                        <CurrencyColumnGlyph column={column} />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                      <span className="font-medium">{column.name}</span>
                      {column.isRequiredForBooking && (
                        <span className="text-red-500 text-xs">*</span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={`h-5 w-5 p-0 transition-opacity ml-auto ${
                              column.config?.role === "time_class"
                                ? "opacity-70 hover:opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                            title={
                              column.config?.role === "time_class"
                                ? "Edit segment names"
                                : "Column options"
                            }
                          >
                            <MoreHorizontal className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openColumnEditor(column)}>
                            <Settings className="h-4 w-4 mr-2" />
                            {column.config?.role === "time_class"
                              ? "Edit segments…"
                              : "Edit Column"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDuplicateColumn(column)}
                          >
                            <Copy className="mr-2 h-4 w-4" />
                            Duplicate Column
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={async () => {
                              if (
                                !confirm(
                                  "Are you sure you want to delete this column? All cell data in this column will be lost."
                                )
                              ) {
                                return;
                              }

                              try {
                                const response = await fetch(
                                  `/api/media-agency/rate-cards/tables/columns/${column.id}`,
                                  {
                                    method: "DELETE",
                                  }
                                );

                                const data = await response.json();
                                if (data.success) {
                                  toast.success("Column deleted");
                                  if (onUpdate) onUpdate();
                                } else {
                                  toast.error(data.error || "Failed to delete column");
                                }
                              } catch (error) {
                                console.error("Error deleting column:", error);
                                toast.error("Failed to delete column");
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Column
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </th>
                );
              })}
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground w-24">
                Bookable
              </th>
              <th className="w-12 p-0"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b hover:bg-muted/20 transition-colors group"
              >
                {/* Checkbox */}
                <td className="pl-3 pr-1">
                  <div className="flex h-[36px] items-center justify-center">
                    <input
                      type="checkbox"
                      className="h-4 w-4 cursor-pointer rounded border-gray-300"
                      checked={selectedRows.has(row.id)}
                      onChange={(e) => {
                        const newSelected = new Set(selectedRows);
                        if (e.target.checked) {
                          newSelected.add(row.id);
                        } else {
                          newSelected.delete(row.id);
                        }
                        setSelectedRows(newSelected);
                      }}
                    />
                  </div>
                </td>
                {columns.map((column) => (
                  <td key={column.id} className="p-0">
                    {renderCell(row, column)}
                  </td>
                ))}
                <td className="px-3 py-2">
                  <Switch
                    checked={row.isBookable}
                    onCheckedChange={() =>
                      handleToggleRowBookable(row.id, row.isBookable)
                    }
                    size="sm"
                  />
                </td>
                <td className="p-0">
                  <div className="flex items-center justify-center h-[36px] opacity-0 group-hover:opacity-100 transition-opacity">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={async () => {
                            if (
                              !confirm(
                                "Are you sure you want to delete this row? This action cannot be undone."
                              )
                            ) {
                              return;
                            }

                            try {
                              const response = await fetch(
                                `/api/media-agency/rate-cards/tables/rows/${row.id}`,
                                {
                                  method: "DELETE",
                                }
                              );

                              const data = await response.json();
                              if (data.success) {
                                toast.success("Row deleted");
                                if (onUpdate) onUpdate();
                              } else {
                                toast.error(
                                  data.error ||
                                    (data.bookingsCount
                                      ? `Cannot delete row with ${data.bookingsCount} booking(s)`
                                      : "Failed to delete row")
                                );
                              }
                            } catch (error) {
                              console.error("Error deleting row:", error);
                              toast.error("Failed to delete row");
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Column */}
      {showAddColumn && (
        <div className="border-t p-3 bg-muted/10 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              placeholder="Column name"
              className="flex-1 h-9"
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target === e.currentTarget) {
                  handleAddColumn();
                } else if (e.key === "Escape") {
                  setShowAddColumn(false);
                  setNewColumnName("");
                  setNewColumnOptions("");
                }
              }}
              autoFocus
            />
            <Select value={newColumnType} onValueChange={setNewColumnType}>
              <SelectTrigger className="w-40 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COLUMN_DATA_TYPES.map((type) => {
                  const Icon = type.icon;
                  return (
                    <SelectItem key={type.value} value={type.value}>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        {type.label}
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <Button size="sm" onClick={handleAddColumn} className="h-9">
              <Check className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setShowAddColumn(false);
                setNewColumnName("");
                setNewColumnOptions("");
              }}
              className="h-9"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          {newColumnType === "DROPDOWN" && (
            <div>
              <Input
                value={newColumnOptions}
                onChange={(e) => setNewColumnOptions(e.target.value)}
                placeholder="Options (comma-separated): e.g., Option 1, Option 2, Option 3"
                className="h-9 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleAddColumn();
                  }
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Add another rates row (segment × day band) */}
      <div className="shrink-0 space-y-2 border-t bg-muted/5 p-3">
        <Button
          variant="ghost"
          className="w-full justify-start font-normal text-muted-foreground hover:bg-muted/30 hover:text-foreground"
          onClick={handleAddRow}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add rate row
        </Button>
        {showGhanaPack ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 w-full justify-start rounded-xl border-slate-200 text-sm font-medium text-slate-700"
            disabled={applyingGhana}
            onClick={applyGhanaSegments}
          >
            <Layers className="mr-2 h-4 w-4" />
            {applyingGhana
              ? "Applying Ghana dayparts…"
              : "Apply Ghana segments (Premium, M1–M4)"}
          </Button>
        ) : null}
      </div>
      </div>
  );

  if (!isExpanded || typeof document === "undefined") {
    return editor;
  }

  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <button
        type="button"
        aria-label="Close expanded table"
        className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-[1px]"
        onClick={() => setIsExpanded(false)}
      />
      <div className="absolute inset-3 z-[1] flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/25">
        {editor}
      </div>
    </div>,
    document.body
  );
}
