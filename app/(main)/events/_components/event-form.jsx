"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { UploadButton } from "@uploadthing/react";
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  Check,
  Gift,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createEvent, updateEvent } from "@/actions/events";
import { EVENT_AUDIENCES, EVENT_CATEGORIES, MAX_AUDIENCES, MAX_PACKAGES, formatGhs, parseAmount } from "@/lib/events";
import { cn } from "@/lib/utils";

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-950/5";
const textareaClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-950/5";
const labelClass = "mb-1.5 block text-xs font-semibold text-slate-700";
const hintClass = "mt-1.5 text-[11px] text-slate-400";
const cardClass = "rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] md:p-6";

function emptyPackage() {
  return {
    id: crypto.randomUUID(),
    name: "",
    description: "",
    cashAmount: "",
    inKindDescription: "",
    inKindValue: "",
    benefits: "",
    slots: "",
  };
}

function toNumber(value) {
  const parsed = parseAmount(value);
  return parsed == null || Number.isNaN(parsed) ? 0 : parsed;
}

function packageIsValid(pkg) {
  return (
    pkg.name.trim().length > 0 &&
    (toNumber(pkg.cashAmount) > 0 || toNumber(pkg.inKindValue) > 0 || pkg.inKindDescription.trim().length > 0)
  );
}

function localInputValue(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function SectionHeader({ step, title, description }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white">
        {step}
      </span>
      <div>
        <h2 className="text-base font-semibold text-slate-950">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
      </div>
    </div>
  );
}

function PackageEditor({ pkg, index, onChange, onRemove, canRemove }) {
  const update = (field) => (event) => onChange({ ...pkg, [field]: event.target.value });

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 md:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-[11px] font-semibold text-slate-600">
            {index + 1}
          </span>
          <p className="truncate text-sm font-semibold text-slate-950">{pkg.name.trim() || `Package ${index + 1}`}</p>
        </div>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-white hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <div>
          <label className={labelClass}>Package name</label>
          <input className={inputClass} value={pkg.name} onChange={update("name")} placeholder="e.g. Headline sponsor" maxLength={80} />
        </div>
        <div>
          <label className={labelClass}>Slots</label>
          <input className={inputClass} type="number" min={1} max={50} value={pkg.slots} onChange={update("slots")} placeholder="Unlimited" />
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Banknote className="h-3.5 w-3.5 text-emerald-600" />
            Cash
          </p>
          <label className="sr-only">Cash contribution in GH₵</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">GH₵</span>
            <input className={cn(inputClass, "pl-11")} type="number" min={0} step="0.01" value={pkg.cashAmount} onChange={update("cashAmount")} placeholder="0" />
          </div>
          <p className={hintClass}>Money the sponsor pays</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Gift className="h-3.5 w-3.5 text-violet-600" />
            In-kind
          </p>
          <input className={inputClass} value={pkg.inKindDescription} onChange={update("inKindDescription")} placeholder="Products, airtime, media or services" maxLength={1000} />
          <div className="relative mt-2">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">GH₵</span>
            <input className={cn(inputClass, "pl-11")} type="number" min={0} step="0.01" value={pkg.inKindValue} onChange={update("inKindValue")} placeholder="Estimated value" />
          </div>
          <p className={hintClass}>Estimated value, never counted as cash</p>
        </div>
      </div>

      <div className="mt-3">
        <label className={labelClass}>What the sponsor gets (one per line)</label>
        <textarea
          className={textareaClass}
          rows={3}
          value={pkg.benefits}
          onChange={update("benefits")}
          placeholder={"Logo on the stage backdrop\nShout-outs during the show\nVIP tickets"}
        />
      </div>
    </div>
  );
}

function ChecklistItem({ done, children }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      <span
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
          done ? "border-slate-950 bg-slate-950 text-white" : "border-dashed border-slate-300"
        )}
      >
        {done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
      </span>
      <span className={done ? "text-slate-900" : "text-slate-500"}>{children}</span>
    </li>
  );
}

function initialFormState(event) {
  if (!event) {
    return { title: "", category: "", description: "", city: "", venue: "", startsAt: "", endsAt: "", fundingTarget: "", imageUrl: "", audienceNote: "" };
  }
  return {
    title: event.title,
    category: event.category,
    description: event.description,
    city: event.city,
    venue: event.venue || "",
    startsAt: localInputValue(new Date(event.startsAt)),
    endsAt: event.endsAt ? localInputValue(new Date(event.endsAt)) : "",
    fundingTarget: event.fundingTarget ? String(event.fundingTarget) : "",
    imageUrl: event.imageUrl || "",
    audienceNote: event.audienceNote || "",
  };
}

function initialPackagesState(event) {
  if (!event?.packages?.length) return [emptyPackage()];
  return event.packages.map((pkg) => ({
    id: pkg.id,
    name: pkg.name,
    description: pkg.description || "",
    cashAmount: pkg.cashAmount != null ? String(pkg.cashAmount) : "",
    inKindDescription: pkg.inKindDescription || "",
    inKindValue: pkg.inKindValue != null ? String(pkg.inKindValue) : "",
    benefits: (pkg.benefits || []).join("\n"),
    slots: pkg.slots != null ? String(pkg.slots) : "",
  }));
}

/** Same form for hosting and editing. In edit mode `initialEvent` pre-fills it. */
export function EventForm({ basePath = "/client/events", initialEvent = null }) {
  const router = useRouter();
  const isEdit = Boolean(initialEvent);
  const packagesLocked = Boolean(initialEvent?.hasPartners);
  const initialStart = initialEvent ? localInputValue(new Date(initialEvent.startsAt)) : "";
  const [isPending, startTransition] = useTransition();
  const [packages, setPackages] = useState(() => initialPackagesState(initialEvent));
  const [form, setForm] = useState(() => initialFormState(initialEvent));
  const [audience, setAudience] = useState(() => initialEvent?.targetAudience || []);

  const minStart = useMemo(() => localInputValue(new Date()), []);
  const setField = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const toggleAudience = (segment) =>
    setAudience((prev) => {
      if (prev.includes(segment)) return prev.filter((item) => item !== segment);
      if (prev.length >= MAX_AUDIENCES) {
        toast.error(`Pick up to ${MAX_AUDIENCES} audiences`);
        return prev;
      }
      return [...prev, segment];
    });

  const updatePackage = (id, next) => setPackages((prev) => prev.map((pkg) => (pkg.id === id ? next : pkg)));
  const removePackage = (id) => setPackages((prev) => prev.filter((pkg) => pkg.id !== id));

  const totals = useMemo(
    () => ({
      cash: packages.reduce((sum, pkg) => sum + toNumber(pkg.cashAmount), 0),
      inKind: packages.reduce((sum, pkg) => sum + toNumber(pkg.inKindValue), 0),
    }),
    [packages]
  );

  const startsAtDate = form.startsAt ? new Date(form.startsAt) : null;
  const checks = {
    title: form.title.trim().length >= 5,
    details: Boolean(form.category) && form.city.trim().length > 0,
    // Required for new events; older events can be edited without it.
    audience: isEdit || audience.length > 0,
    date:
      Boolean(startsAtDate) &&
      !Number.isNaN(startsAtDate.getTime()) &&
      (startsAtDate.getTime() > Date.now() || (isEdit && form.startsAt === initialStart)),
    description: form.description.trim().length >= 20,
    packages: packages.length > 0 && packages.every(packageIsValid),
  };
  const ready = Object.values(checks).every(Boolean);
  const totalChecks = Object.keys(checks).length;
  const doneCount = Object.values(checks).filter(Boolean).length;

  // Drafts are only possible for new events and for events that are still drafts.
  const canSaveDraft = !isEdit || initialEvent.status === "DRAFT";
  const isDraft = isEdit && initialEvent.status === "DRAFT";

  const onSubmit = (event) => {
    event.preventDefault();
    save("submit");
  };

  const save = (intent) => {
    if (!ready) {
      toast.error(intent === "draft" ? "Complete the checklist to save your draft" : "Complete the checklist before submitting");
      return;
    }

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value));
    data.append("targetAudience", JSON.stringify(audience));
    data.append("intent", intent);
    data.append(
      "packages",
      JSON.stringify(
        packages.map((pkg) => ({
          ...pkg,
          benefits: pkg.benefits.split("\n").map((line) => line.trim()).filter(Boolean),
        }))
      )
    );

    startTransition(async () => {
      try {
        if (isEdit) {
          const result = await updateEvent(initialEvent.id, data);
          if (intent === "draft") toast.success("Draft saved. Only you can see it.");
          else if (isDraft && result.needsReview) toast.success("Submitted for review. We'll let you know once it's live.");
          else
            toast.success(
              result.needsReview
                ? "Saved. Changes to the date, place, category or packages were sent for review."
                : "Changes saved"
            );
        } else {
          await createEvent(data);
          toast.success(
            intent === "draft" ? "Draft saved. Only you can see it." : "Event submitted for review. We'll let you know once it's live."
          );
        }
        router.push(`${basePath}/manage`);
      } catch (error) {
        toast.error(error.message || (isEdit ? "Could not save changes" : "Could not create the event"));
      }
    });
  };

  const handleUploadComplete = (res) => {
    const file = Array.isArray(res) ? res[0] : res;
    const url = file?.serverData?.url || file?.ufsUrl || file?.url || (file?.key ? `https://utfs.io/f/${file.key}` : null);
    if (url) {
      setForm((prev) => ({ ...prev, imageUrl: url }));
      toast.success("Cover image uploaded");
    } else {
      toast.error("Upload finished but the image link was not found");
    }
  };

  const submitButton = (
    <button
      type="submit"
      disabled={isPending || !ready}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {isEdit && !isDraft ? "Save changes" : "Submit for review"}
    </button>
  );

  const draftButton = canSaveDraft ? (
    <button
      type="button"
      onClick={() => save("draft")}
      disabled={isPending || !ready}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      Save draft
    </button>
  ) : null;

  const actionButtons = (
    <div className="flex flex-col gap-2">
      {draftButton}
      {submitButton}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl pb-20">
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-950">
        <ArrowLeft className="h-4 w-4" />
        Back to events
      </Link>

      <div className="mt-4 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Events marketplace</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 md:text-3xl">
          {isEdit ? "Edit event" : "Host an event"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {isDraft
            ? "This is a draft. Only you can see it until you submit it for review."
            : isEdit
              ? "Title, description and cover changes go live straight away. Changing the date, place, category or packages on a live event sends it back for review."
              : "Tell sponsors what you're organizing and what they can back. Save a draft once the checklist is complete, or submit it and Payollar reviews it before it goes live."}
        </p>
      </div>

      <form onSubmit={onSubmit} className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className={cardClass}>
            <SectionHeader step={1} title="The basics" description="What it is and why sponsors should care." />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className={labelClass}>Event title</label>
                <input className={inputClass} value={form.title} onChange={setField("title")} maxLength={120} required placeholder="e.g. Accra Sound Festival 2027" />
              </div>
              <div className="md:col-span-2">
                <label className={labelClass}>Category</label>
                <div className="flex flex-wrap gap-2">
                  {EVENT_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, category }))}
                      className={cn(
                        "h-9 rounded-full border px-3.5 text-xs font-semibold transition",
                        form.category === category
                          ? "border-slate-950 bg-slate-950 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Target audience</label>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    {audience.length} / {MAX_AUDIENCES}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {EVENT_AUDIENCES.map((segment) => {
                    const selected = audience.includes(segment);
                    return (
                      <button
                        key={segment}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleAudience(segment)}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition",
                          selected
                            ? "border-slate-950 bg-slate-950 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        {segment}
                      </button>
                    );
                  })}
                </div>
                <input
                  className={cn(inputClass, "mt-3")}
                  value={form.audienceNote}
                  onChange={setField("audienceNote")}
                  maxLength={300}
                  placeholder="Optional details, e.g. ages 18–30, mostly Accra, about 2,000 attendees"
                />
                <p className={hintClass}>Sponsors use this to judge whether your crowd matches their customers.</p>
              </div>
              <div className="md:col-span-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">About the event</label>
                  <span className={cn("text-[11px] tabular-nums", form.description.trim().length >= 20 ? "text-slate-400" : "text-amber-600")}>
                    {form.description.length} / 5000
                  </span>
                </div>
                <textarea
                  className={textareaClass}
                  rows={6}
                  value={form.description}
                  onChange={setField("description")}
                  required
                  maxLength={5000}
                  placeholder="What is the event, who attends, how many people, and why is it a good fit for sponsors?"
                />
                <p className={hintClass}>At least 20 characters. Clear audience details get more proposals.</p>
              </div>
            </div>
          </section>

          <section className={cardClass}>
            <SectionHeader step={2} title="When and where" />
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass}>City</label>
                <input className={inputClass} value={form.city} onChange={setField("city")} maxLength={80} required placeholder="Accra" />
              </div>
              <div>
                <label className={labelClass}>Venue (optional)</label>
                <input className={inputClass} value={form.venue} onChange={setField("venue")} maxLength={160} placeholder="Venue name" />
              </div>
              <div>
                <label className={labelClass}>Starts</label>
                <input className={inputClass} type="datetime-local" min={minStart} value={form.startsAt} onChange={setField("startsAt")} required />
              </div>
              <div>
                <label className={labelClass}>Ends (optional)</label>
                <input className={inputClass} type="datetime-local" min={form.startsAt || minStart} value={form.endsAt} onChange={setField("endsAt")} />
              </div>
            </div>
          </section>

          <section className={cardClass}>
            <SectionHeader step={3} title="Cover image" description="Shown on the marketplace and your share link." />
            {form.imageUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={form.imageUrl} alt="Event cover" className="h-52 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}
                  className="absolute right-3 top-3 inline-flex h-8 items-center gap-1 rounded-full bg-white/95 px-3 text-xs font-semibold text-slate-800 shadow hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm">
                  <ImagePlus className="h-5 w-5" />
                </span>
                <p className="text-sm text-slate-500">A wide photo or poster works best.</p>
                <UploadButton
                  endpoint="serviceImage"
                  appearance={{
                    container: "w-full max-w-xs items-stretch gap-1",
                    button: "h-10 w-full rounded-full bg-slate-950 text-sm font-medium text-white",
                    allowedContent: "text-xs text-slate-400",
                  }}
                  onClientUploadComplete={handleUploadComplete}
                  onUploadError={(error) => toast.error(`Upload failed: ${error.message || "Please try again."}`)}
                />
              </div>
            )}
          </section>

          <section className={cardClass}>
            <SectionHeader
              step={4}
              title="Funding and packages"
              description="Cash and in-kind value are kept separate everywhere. In-kind is an estimate, never counted as cash."
            />

            <div className="mb-5 max-w-xs">
              <label className={labelClass}>Funding target, cash (optional)</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">GH₵</span>
                <input className={cn(inputClass, "pl-11")} type="number" min={0} step="0.01" value={form.fundingTarget} onChange={setField("fundingTarget")} placeholder="0" />
              </div>
              <p className={hintClass}>How much cash you aim to raise in total.</p>
            </div>

            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-950">Sponsorship packages</p>
              <span className="text-xs text-slate-400">
                {packages.length} / {MAX_PACKAGES}
              </span>
            </div>

            {packagesLocked ? (
              <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                Packages are locked because partners have already joined. Contact Payollar support to change them.
              </p>
            ) : null}
            <fieldset disabled={packagesLocked} className="contents">
            <div className="space-y-4">
              {packages.map((pkg, index) => (
                <PackageEditor
                  key={pkg.id}
                  pkg={pkg}
                  index={index}
                  canRemove={packages.length > 1}
                  onChange={(next) => updatePackage(pkg.id, next)}
                  onRemove={() => removePackage(pkg.id)}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={packages.length >= MAX_PACKAGES}
              onClick={() => setPackages((prev) => [...prev, emptyPackage()])}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-dashed border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add another package
            </button>
            </fieldset>
          </section>

          <div className="lg:hidden">{actionButtons}</div>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
            <div className="relative h-32 bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9]">
              {form.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : null}
              {form.category ? (
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-900">
                  {form.category}
                </span>
              ) : null}
            </div>
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Preview</p>
              <p className={cn("mt-1 line-clamp-2 text-base font-semibold", form.title.trim() ? "text-slate-950" : "text-slate-300")}>
                {form.title.trim() || "Your event title"}
              </p>
              <div className="mt-2 space-y-1 text-xs text-slate-500">
                <p className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                  {startsAtDate && !Number.isNaN(startsAtDate.getTime()) ? format(startsAtDate, "EEE, MMM d, yyyy · p") : "Date and time"}
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {[form.venue.trim(), form.city.trim()].filter(Boolean).join(", ") || "Venue and city"}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cash</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{formatGhs(totals.cash)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">In-kind (est.)</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{formatGhs(totals.inKind)}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                {packages.length} {packages.length === 1 ? "package" : "packages"}, one of each
              </p>
              {audience.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  {audience.map((segment) => (
                    <span key={segment} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                      {segment}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          <section className={cardClass}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950">Ready to submit?</h2>
              <span className="text-xs tabular-nums text-slate-400">{doneCount} of {totalChecks}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-slate-950 transition-all" style={{ width: `${(doneCount / totalChecks) * 100}%` }} />
            </div>
            <ul className="mt-4 space-y-2.5">
              <ChecklistItem done={checks.title}>Event title</ChecklistItem>
              <ChecklistItem done={checks.details}>Category and city</ChecklistItem>
              <ChecklistItem done={checks.audience}>Target audience</ChecklistItem>
              <ChecklistItem done={checks.date}>A future start date</ChecklistItem>
              <ChecklistItem done={checks.description}>Description (20+ characters)</ChecklistItem>
              <ChecklistItem done={checks.packages}>Every package has a name and an offer</ChecklistItem>
            </ul>
            <div className="mt-5 hidden lg:block">{actionButtons}</div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              After you submit, Payollar reviews the event. You&apos;ll be notified when it&apos;s live or if anything needs changing.
            </p>
          </section>
        </aside>
      </form>
    </div>
  );
}
