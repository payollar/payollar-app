"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

function progressIndex(steps) {
  if (!steps?.length) return 0;
  if (steps.every((step) => step.state === "done")) return steps.length - 1;
  const current = steps.findIndex((step) => step.state === "current");
  if (current >= 0) return current;
  return steps.reduce(
    (acc, step, index) => (step.state === "done" ? index : acc),
    0
  );
}

function StepDot({ done, current, reached }) {
  return (
    <span
      className={cn(
        "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-500",
        done &&
          "border-[#2563eb] bg-[#2563eb] text-white shadow-[0_0_0_4px_rgba(37,99,235,0.12)]",
        current &&
          "border-[#2563eb] bg-white text-[#2563eb] shadow-[0_0_0_4px_rgba(37,99,235,0.16)]",
        !done &&
          !current &&
          reached &&
          "border-[#93c5fd] bg-white text-[#2563eb]",
        !done &&
          !current &&
          !reached &&
          "border-slate-200 bg-white text-slate-300"
      )}
    >
      {current ? (
        <span className="absolute inset-0 animate-ping rounded-full bg-[#2563eb]/15" />
      ) : null}
      {done ? (
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
      ) : current ? (
        <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
      ) : null}
    </span>
  );
}

export function CampaignProgress({ steps }) {
  const [ready, setReady] = useState(false);
  const activeIndex = progressIndex(steps);
  const fillPct =
    steps.length <= 1 ? 100 : (activeIndex / (steps.length - 1)) * 100;

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.18)] sm:p-4">
      <h2 className="text-sm font-semibold text-slate-950">Campaign progress</h2>

      {/* Mobile: vertical timeline */}
      <ol className="relative mt-4 space-y-0 sm:hidden">
        {steps.map((step, index) => {
          const done = step.state === "done";
          const current = step.state === "current";
          const reached = index <= activeIndex;
          const isLast = index === steps.length - 1;
          const segmentFilled = index < activeIndex;

          return (
            <li key={step.label} className="relative flex gap-3">
              <div className="flex w-7 flex-col items-center">
                <StepDot done={done} current={current} reached={reached} />
                {!isLast ? (
                  <span
                    className={cn(
                      "mt-1 w-[3px] flex-1 min-h-[1.75rem] rounded-full transition-colors duration-700",
                      segmentFilled || (done && !current)
                        ? "bg-[#2563eb]"
                        : "bg-slate-100"
                    )}
                  />
                ) : null}
              </div>
              <div className={cn("min-w-0 pb-4", isLast && "pb-0")}>
                <p
                  className={cn(
                    "text-sm font-semibold leading-tight",
                    done || current ? "text-slate-900" : "text-slate-400"
                  )}
                >
                  {step.label}
                </p>
                {step.time ? (
                  <p className="mt-0.5 text-[11px] text-slate-400">{step.time}</p>
                ) : current ? (
                  <p className="mt-0.5 text-[11px] font-medium text-[#2563eb]">
                    Current step
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Desktop: horizontal track */}
      <div className="relative mt-5 hidden px-1 sm:block sm:px-2">
        <div
          className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[13px] h-[3px] overflow-hidden rounded-full bg-slate-100"
          aria-hidden
        >
          <div
            className={cn(
              "relative h-full origin-left rounded-full bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#93c5fd] transition-[width,opacity] duration-1000 ease-out",
              ready ? "opacity-100" : "opacity-0"
            )}
            style={{ width: ready ? `${fillPct}%` : "0%" }}
          >
            <span
              className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/55 to-transparent"
              style={{
                animation: ready
                  ? "campaign-progress-shimmer 1.7s ease-in-out infinite"
                  : "none",
              }}
            />
          </div>
        </div>

        <div className="relative flex justify-between gap-1">
          {steps.map((step, index) => {
            const done = step.state === "done";
            const current = step.state === "current";
            const reached = index <= activeIndex;

            return (
              <div
                key={step.label}
                className="relative z-[1] min-w-0 flex-1 text-center"
              >
                <div className="mx-auto w-fit">
                  <StepDot done={done} current={current} reached={reached} />
                </div>
                <p
                  className={cn(
                    "mt-2 text-[11px] font-semibold leading-tight transition-colors duration-300",
                    done || current ? "text-slate-900" : "text-slate-400"
                  )}
                >
                  {step.label}
                </p>
                {step.time ? (
                  <p className="mt-0.5 text-[10px] leading-tight text-slate-400">
                    {step.time}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        @keyframes campaign-progress-shimmer {
          0% { transform: translateX(-140%); }
          100% { transform: translateX(320%); }
        }
      `}</style>
    </section>
  );
}
