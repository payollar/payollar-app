"use client";

import { useEffect, useState } from "react";
import { UploadButton } from "@uploadthing/react";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Sparkles,
  Trash2,
  FileImage,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function fileFromUpload(res) {
  const item = Array.isArray(res) ? res[0] : res;
  if (!item) return null;
  const ufsUrl = item.ufsUrl || item.serverData?.ufsUrl || null;
  const url =
    ufsUrl ||
    item.url ||
    item.serverData?.url ||
    (item.key ? `https://utfs.io/f/${item.key}` : null);
  if (!url) return null;
  return {
    url,
    ufsUrl: ufsUrl || url,
    name: item.name || item.serverData?.name || "rate-card",
    type: item.type || item.serverData?.type || "",
  };
}

function formatRatePreview(rates = {}) {
  const entries = Object.entries(rates).filter(
    ([, v]) => v != null && Number(v) > 0
  );
  if (!entries.length) return "no prices";
  return entries
    .slice(0, 4)
    .map(([k, v]) => {
      const label =
        k === "rate"
          ? "rate"
          : k.endsWith("min")
            ? k
            : `${k}s`;
      return `${label} ${Number(v).toLocaleString("en-GH")}`;
    })
    .join(" · ");
}

const EXTRACT_STAGES = [
  "Uploading & preparing…",
  "Reading full rate tables…",
  "Filling segments & product columns…",
  "Repairing gaps for accuracy…",
  "Building publish-ready draft…",
];

export function RateCardAiImport({ rateCardId, onApplied }) {
  const [files, setFiles] = useState([]);
  const [extracting, setExtracting] = useState(false);
  const [extractStage, setExtractStage] = useState(0);
  const [applying, setApplying] = useState(false);
  const [draft, setDraft] = useState(null);
  const [summary, setSummary] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set());

  const clearDraft = () => {
    setDraft(null);
    setSummary(null);
    setExpanded(new Set());
  };

  useEffect(() => {
    if (!extracting) {
      setExtractStage(0);
      return undefined;
    }
    setExtractStage(0);
    const timers = [
      setTimeout(() => setExtractStage(1), 1200),
      setTimeout(() => setExtractStage(2), 9000),
      setTimeout(() => setExtractStage(3), 22000),
      setTimeout(() => setExtractStage(4), 40000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [extracting]);

  const runExtract = async (nextFiles = files) => {
    if (!nextFiles.length) {
      toast.error("Upload a photo or PDF of the rate card first");
      return;
    }
    setExtracting(true);
    clearDraft();
    try {
      const response = await fetch(
        `/api/media-agency/rate-cards/${rateCardId}/ai-import/extract`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ files: nextFiles }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not read rate card");
      }
      const sectionCount = data.summary?.sectionCount || 0;
      const rowCount = data.summary?.rowCount || 0;
      if (!sectionCount || !rowCount) {
        throw new Error(
          "AI found labels but no usable prices. Try a clearer photo of the rate table, then re-run."
        );
      }
      const score =
        data.completeness?.score ?? data.summary?.completenessScore ?? null;
      setDraft(data.draft);
      setSummary({
        ...(data.summary || {}),
        enriched: Boolean(data.enriched),
        repaired: Boolean(data.repaired),
        model: data.model || null,
        completenessScore: score,
        completenessGaps:
          data.completeness?.gaps || data.summary?.completenessGaps || [],
      });
      // Auto-expand first section for price preview
      const firstTitle = data.draft?.sections?.[0]?.title;
      if (firstTitle) setExpanded(new Set([firstTitle]));
      const quality =
        score == null
          ? ""
          : score >= 80
            ? " · high completeness"
            : score >= 60
              ? " · review a few cells"
              : " · check gaps before apply";
      toast.success(
        `Found ${sectionCount} format${
          sectionCount === 1 ? "" : "s"
        } · ${rowCount} row${rowCount === 1 ? "" : "s"}${
          data.repaired ? " (repaired)" : data.enriched ? " (refined)" : ""
        }${quality}`
      );
    } catch (error) {
      const { humanizeAiClientError } = await import("@/lib/openai-errors");
      toast.error(
        humanizeAiClientError(error.message || "AI import failed")
      );
    } finally {
      setExtracting(false);
    }
  };

  const runApply = async () => {
    if (!draft?.sections?.length) return;
    setApplying(true);
    try {
      const response = await fetch(
        `/api/media-agency/rate-cards/${rateCardId}/ai-import/apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draft, replaceExisting }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not apply draft");
      }
      const parts = [];
      if (data.replaced) {
        parts.push(
          `updated ${data.replaced} existing format${
            data.replaced === 1 ? "" : "s"
          }`
        );
      }
      const newlyAdded = Math.max(
        0,
        (data.applied || 0) - (data.replaced || 0)
      );
      if (newlyAdded) {
        parts.push(
          `added ${newlyAdded} new format${newlyAdded === 1 ? "" : "s"}`
        );
      }
      if (data.skipped) {
        parts.push(`skipped ${data.skipped}`);
      }
      toast.success(
        parts.length
          ? `${parts.join(" · ")}. Open Guide if you need to fix a cell.`
          : `Applied ${data.applied || 0} format${
              data.applied === 1 ? "" : "s"
            }`
      );
      clearDraft();
      setFiles([]);
      onApplied?.();
    } catch (error) {
      toast.error(error.message || "Failed to apply draft");
    } finally {
      setApplying(false);
    }
  };

  const toggleExpanded = (title) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  return (
    <div className="rounded-2xl border border-dashed border-[#bfd4ff] bg-[#f5f8ff] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0055ff]/10 text-[#0055ff]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-semibold text-slate-950">
              Import with AI
            </h3>
          </div>
          <p className="text-xs text-slate-500 sm:text-sm">
            Clear upright photo or PDF of the main rate table. Matching formats
            (like TVC) are updated when you apply.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <UploadButton
          endpoint="rateCardImport"
          onClientUploadComplete={(res) => {
            const uploaded = (Array.isArray(res) ? res : [res])
              .map(fileFromUpload)
              .filter(Boolean);
            if (!uploaded.length) {
              toast.error("Upload finished but no file URL returned");
              return;
            }
            const next = [...files, ...uploaded].slice(0, 4);
            setFiles(next);
            toast.success("Uploaded — reading rate card…");
            runExtract(next);
          }}
          onUploadError={(error) => {
            toast.error(error.message || "Upload failed");
          }}
          appearance={{
            button:
              "ut-ready:bg-[#0055ff] ut-uploading:cursor-not-allowed h-10 rounded-full bg-[#0055ff] px-4 text-xs font-semibold text-white after:bg-[#0046d4]",
            allowedContent: "text-[11px] text-slate-400",
          }}
        />
        {files.length ? (
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full"
            disabled={extracting}
            onClick={() => runExtract(files)}
          >
            {extracting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            {extracting ? "Reading…" : "Re-run AI"}
          </Button>
        ) : null}
      </div>

      {extracting ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#bfd4ff]/60 bg-white/80 px-3 py-2.5 text-xs text-slate-600">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0055ff]" />
          <span>{EXTRACT_STAGES[extractStage] || EXTRACT_STAGES[0]}</span>
        </div>
      ) : null}

      {files.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {files.map((file) => (
            <li
              key={file.url}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600"
            >
              <FileImage className="h-3.5 w-3.5" />
              <span className="max-w-[160px] truncate">{file.name}</span>
              <button
                type="button"
                className="text-slate-400 hover:text-rose-600"
                onClick={() =>
                  setFiles((prev) => prev.filter((f) => f.url !== file.url))
                }
                aria-label="Remove file"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {draft?.sections?.length ? (
        <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-950">
                Draft ready — check prices
              </p>
              <p className="text-xs text-slate-500">
                {summary?.sectionCount || 0} formats · {summary?.rowCount || 0}{" "}
                rows
                {draft.stationName ? ` · ${draft.stationName}` : ""}
                {summary?.completenessScore != null
                  ? ` · ${summary.completenessScore}% complete`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {summary?.detectedLayout === "ghana_m_classes" ? (
                <Badge
                  variant="outline"
                  className="rounded-full border-emerald-200 bg-emerald-50 text-[10px] uppercase text-emerald-700"
                >
                  Ghana M-classes
                </Badge>
              ) : null}
              {summary?.completenessScore != null ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "rounded-full text-[10px] uppercase",
                    summary.completenessScore >= 80
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : summary.completenessScore >= 60
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                  )}
                >
                  {summary.completenessScore}% ready
                </Badge>
              ) : null}
              {summary?.repaired ? (
                <Badge
                  variant="outline"
                  className="rounded-full border-violet-200 bg-violet-50 text-[10px] uppercase text-violet-700"
                >
                  repaired
                </Badge>
              ) : summary?.enriched ? (
                <Badge
                  variant="outline"
                  className="rounded-full border-sky-200 bg-sky-50 text-[10px] uppercase text-sky-700"
                >
                  refined
                </Badge>
              ) : null}
              {(summary?.kinds || []).map((kind) => (
                <Badge
                  key={kind}
                  variant="outline"
                  className="rounded-full text-[10px] uppercase"
                >
                  {kind}
                </Badge>
              ))}
            </div>
          </div>

          {Array.isArray(summary?.completenessGaps) &&
          summary.completenessGaps.length &&
          (summary.completenessScore == null ||
            summary.completenessScore < 85) ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-900">
              <p className="font-semibold">Still check before apply</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-800/90">
                {summary.completenessGaps.slice(0, 4).map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <ul className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
            {draft.sections.map((section) => {
              const isOpen = expanded.has(section.title);
              const previewRows = (section.rows || []).slice(0, 3);
              return (
                <li
                  key={`${section.title}-${section.kind}`}
                  className="rounded-xl bg-slate-50"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(section.title)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{section.title}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {section.kind} · {section.rows?.length || 0} rows
                    </span>
                  </button>
                  {isOpen && previewRows.length ? (
                    <ul className="space-y-1 border-t border-slate-100 px-3 py-2">
                      {previewRows.map((row, idx) => (
                        <li
                          key={`${row.segment}-${row.days}-${idx}`}
                          className="text-[11px] leading-snug text-slate-600"
                        >
                          <span className="font-medium text-slate-800">
                            {row.segment}
                          </span>
                          {row.days ? ` · ${row.days}` : ""}
                          {row.timeRange ? ` · ${row.timeRange}` : ""}
                          <span className="block text-slate-500">
                            {formatRatePreview(row.rates)}
                          </span>
                        </li>
                      ))}
                      {(section.rows?.length || 0) > previewRows.length ? (
                        <li className="text-[10px] text-slate-400">
                          +{section.rows.length - previewRows.length} more rows
                          after apply
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2">
              <Switch
                id="replace-existing"
                checked={replaceExisting}
                onCheckedChange={setReplaceExisting}
              />
              <Label
                htmlFor="replace-existing"
                className="text-xs font-normal text-slate-600"
              >
                Wipe all formats first (matching names update either way)
              </Label>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full"
                onClick={clearDraft}
                disabled={applying}
              >
                Discard
              </Button>
              <Button
                type="button"
                className={cn(
                  "h-9 rounded-full bg-[#0055ff] text-white hover:bg-[#0046d4]"
                )}
                disabled={
                  applying ||
                  !(summary?.sectionCount > 0 && summary?.rowCount > 0)
                }
                onClick={runApply}
              >
                {applying ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Check className="mr-2 h-4 w-4" />
                )}
                {applying ? "Applying…" : "Apply to rate card"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
