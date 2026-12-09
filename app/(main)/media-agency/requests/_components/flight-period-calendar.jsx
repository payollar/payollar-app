"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isBetween(day, start, end) {
  const t = day.getTime();
  return t > start.getTime() && t < end.getTime();
}

function daysInMonthGrid(year, month) {
  // Monday-first grid
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Sun=0 -> 6
  const daysCount = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysCount; day += 1) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function monthLabel(year, month) {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

export function FlightPeriodCalendar({ startDate, endDate, label }) {
  const start = startDate ? startOfDay(new Date(startDate)) : null;
  const end = endDate ? startOfDay(new Date(endDate)) : null;
  const hasRange =
    start &&
    end &&
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime());

  const initial = hasRange ? start : new Date();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState({
    year: initial.getFullYear(),
    month: initial.getMonth(),
  });
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const startKey = hasRange ? start.getTime() : 0;

  useEffect(() => {
    if (!open || !hasRange) return;
    setCursor({ year: start.getFullYear(), month: start.getMonth() });
    // Depend on primitive timestamp, not Date object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hasRange, startKey]);

  const cells = useMemo(
    () => daysInMonthGrid(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const shiftMonth = (delta) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  return (
    <div ref={rootRef} className="relative inline-flex min-w-0 max-w-full items-center gap-1.5">
      <span className="truncate">{label}</span>
      {hasRange ? (
        <button
          type="button"
          aria-label="View flight period calendar"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={cn(
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#d6e6ff] bg-[#e8f1ff] text-[#2563eb] transition",
            "hover:border-[#2563eb]/40 hover:bg-[#dbeafe]",
            open && "border-[#2563eb] bg-[#dbeafe]"
          )}
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>
      ) : null}

      {open && hasRange ? (
        <div
          role="dialog"
          aria-label="Flight period calendar"
          className="absolute left-0 top-[calc(100%+0.5rem)] z-40 w-[272px] rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.45)] sm:left-auto sm:right-0"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="text-sm font-semibold text-slate-950">
              {monthLabel(cursor.year, cursor.month)}
            </p>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Close calendar"
                onClick={() => setOpen(false)}
                className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
            {WEEKDAYS.map((day, index) => (
              <span key={`${day}-${index}`} className="py-1">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((day, index) => {
              if (!day) {
                return <span key={`empty-${index}`} className="h-8" />;
              }

              const isStart = sameDay(day, start);
              const isEnd = sameDay(day, end);
              const inRange = isBetween(day, start, end);
              const isEdge = isStart || isEnd;
              // Row range background: fill middle of in-range / edges
              const prev = cells[index - 1];
              const next = cells[index + 1];
              const continueLeft =
                (inRange || isEnd) &&
                prev &&
                (sameDay(prev, start) ||
                  isBetween(prev, start, end) ||
                  sameDay(prev, end));
              const continueRight =
                (inRange || isStart) &&
                next &&
                (sameDay(next, end) ||
                  isBetween(next, start, end) ||
                  sameDay(next, start));

              return (
                <div
                  key={`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`}
                  className={cn(
                    "relative flex h-8 items-center justify-center",
                    (inRange || isEdge) && "bg-[#eef4ff]",
                    continueLeft && "rounded-l-none",
                    continueRight && "rounded-r-none",
                    isStart && !continueLeft && "rounded-l-full",
                    isEnd && !continueRight && "rounded-r-full",
                    inRange && !continueLeft && "rounded-l-full",
                    inRange && !continueRight && "rounded-r-full"
                  )}
                >
                  <span
                    className={cn(
                      "relative z-[1] flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-medium",
                      isEdge && "bg-[#2563eb] font-semibold text-white",
                      inRange && !isEdge && "text-slate-800",
                      !isEdge && !inRange && "text-slate-700"
                    )}
                  >
                    {day.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="mt-2 border-t border-slate-100 pt-2 text-center text-[11px] text-slate-500">
            {start.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
            {" – "}
            {end.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
}
