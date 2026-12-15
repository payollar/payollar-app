"use client";

import { useState } from "react";
import { UploadButton } from "@uploadthing/react";
import { toast } from "sonner";
import {
  Check,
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

export function RateCardAiImport({ rateCardId, onApplied }) {
  const [files, setFiles] = useState([]);
  const [extracting, setExtracting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [draft, setDraft] = useState(null);
  const [summary, setSummary] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const clearDraft = () => {
    setDraft(null);
    setSummary(null);
  };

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
      setDraft(data.draft);
      setSummary({
        ...(data.summary || {}),
        enriched: Boolean(data.enriched),
        filledMissing: Boolean(data.filledMissing),
        inventoryCount: data.inventory?.products?.length || 0,
      });
      const passes = [
        data.enriched ? "spot refine" : null,
        data.filledMissing ? "product fill" : null,
      ].filter(Boolean);
      toast.success(
        `Found ${data.summary?.sectionCount || 0} format${
          data.summary?.sectionCount === 1 ? "" : "s"
        }${passes.length ? ` (${passes.join(" · ")})` : ""} — review and apply`
      );
    } catch (error) {
      toast.error(error.message || "AI import failed");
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
      toast.success(
        `Added ${data.applied} section${data.applied === 1 ? "" : "s"}${
          data.skipped ? ` · skipped ${data.skipped} existing` : ""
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
            Upload a clear photo or PDF of your rate card.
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
            {extracting ? "Reading (multi-pass)…" : "Re-run AI"}
          </Button>
        ) : null}
      </div>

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
                Draft ready
              </p>
              <p className="text-xs text-slate-500">
                {summary?.sectionCount || 0} formats · {summary?.rowCount || 0}{" "}
                rows
                {draft.stationName ? ` · ${draft.stationName}` : ""}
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
              {summary?.enriched || summary?.filledMissing ? (
                <Badge
                  variant="outline"
                  className="rounded-full border-sky-200 bg-sky-50 text-[10px] uppercase text-sky-700"
                >
                  multi-pass
                </Badge>
              ) : null}
              {summary?.inventoryCount ? (
                <Badge
                  variant="outline"
                  className="rounded-full text-[10px] uppercase"
                >
                  {summary.inventoryCount} spotted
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

          <ul className="max-h-48 space-y-1.5 overflow-y-auto text-sm">
            {draft.sections.map((section) => (
              <li
                key={`${section.title}-${section.kind}`}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
              >
                <span className="min-w-0 truncate font-medium text-slate-800">
                  {section.title}
                </span>
                <span className="shrink-0 text-[11px] text-slate-500">
                  {section.kind} · {section.rows?.length || 0} rows
                  {typeof section.confidence === "number"
                    ? ` · ${Math.round(section.confidence * 100)}%`
                    : ""}
                </span>
              </li>
            ))}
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
                Replace existing sections on this card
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
                disabled={applying}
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
