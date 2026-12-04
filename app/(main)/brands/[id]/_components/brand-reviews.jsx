"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Loader2, MessageSquareText, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteBrandReview, submitBrandReview } from "@/actions/brand-reviews";
import { creatorProfilePath } from "@/lib/creator-profile-url";

export function Stars({ value = 0, size = "h-4 w-4" }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rounded} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= rounded ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}`}
        />
      ))}
    </span>
  );
}

function Initial({ name, imageUrl }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-sm font-semibold text-slate-500">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        (name || "?").charAt(0).toUpperCase()
      )}
    </span>
  );
}

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function ReviewForm({ brandId, initial, onDone }) {
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating || 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(initial?.comment || "");
  const [pending, startTransition] = useTransition();
  const active = hover || rating;

  const submit = () => {
    if (!rating) {
      toast.error("Choose a star rating first.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await submitBrandReview(brandId, { rating, comment });
        toast.success(result.updated ? "Review updated." : "Thanks, your review is live.");
        onDone?.();
        router.refresh();
      } catch (error) {
        toast.error(error?.message || "Couldn't save your review.");
      }
    });
  };

  const remove = () => {
    if (!window.confirm("Delete your review of this brand?")) return;
    startTransition(async () => {
      try {
        await deleteBrandReview(brandId);
        toast.success("Review deleted.");
        setRating(0);
        setComment("");
        onDone?.();
        router.refresh();
      } catch (error) {
        toast.error(error?.message || "Couldn't delete your review.");
      }
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-[#f7f8fc] p-4">
      <p className="text-sm font-semibold text-slate-950">{initial ? "Your review" : "How was working with this brand?"}</p>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex items-center" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              aria-label={`${star} star${star > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(star)}
              onClick={() => setRating(star)}
              className="p-0.5"
            >
              <Star className={`h-7 w-7 transition ${star <= active ? "fill-amber-400 text-amber-400" : "fill-white text-slate-300"}`} />
            </button>
          ))}
        </div>
        <span className="text-sm text-slate-500">{RATING_WORDS[active] || "Tap to rate"}</span>
      </div>
      <textarea
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={1000}
        rows={3}
        placeholder="Share what it was like: clear briefs, fair pay, how quickly they paid and replied."
        className="mt-3 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" onClick={submit} disabled={pending} className="rounded-full bg-slate-950 text-white hover:bg-slate-800">
          {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
          {initial ? "Update review" : "Post review"}
        </Button>
        {initial ? (
          <button type="button" onClick={remove} disabled={pending} className="text-sm font-medium text-red-600 hover:underline">
            Delete
          </button>
        ) : null}
        <span className="ml-auto text-xs text-slate-400">{comment.length}/1000</span>
      </div>
    </div>
  );
}

export function BrandReviews({ brandId, averageRating, reviewCount, reviews, canReview, myReview, viewerRole, isOwner }) {
  const [editing, setEditing] = useState(false);

  const breakdown = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((review) => review.rating === star).length,
  }));
  const breakdownTotal = reviews.length || 1;

  return (
    <div className="space-y-5">
      {reviewCount > 0 ? (
        <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
          <div className="text-center sm:w-36">
            <p className="text-5xl font-semibold tracking-tight text-slate-950">{averageRating.toFixed(1)}</p>
            <div className="mt-2 flex justify-center">
              <Stars value={averageRating} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {reviewCount} review{reviewCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex-1 space-y-1.5">
            {breakdown.map(({ star, count }) => (
              <div key={star} className="flex items-center gap-2 text-xs text-slate-500">
                <span className="w-3 tabular-nums">{star}</span>
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(count / breakdownTotal) * 100}%` }} />
                </span>
                <span className="w-5 text-right tabular-nums">{count}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {canReview ? (
        myReview && !editing ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
            <div className="flex items-center gap-3">
              <Stars value={myReview.rating} />
              <p className="text-sm font-medium text-emerald-900">You reviewed this brand</p>
            </div>
            <button type="button" onClick={() => setEditing(true)} className="text-sm font-medium text-emerald-900 hover:underline">
              Edit
            </button>
          </div>
        ) : (
          <ReviewForm brandId={brandId} initial={myReview} onDone={() => setEditing(false)} />
        )
      ) : viewerRole === "CREATOR" && !isOwner ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm text-slate-500">
          You can review this brand once you&apos;ve worked with them, for example after they accept your application.
        </p>
      ) : null}

      {reviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <MessageSquareText className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-slate-900">No reviews yet</p>
          <p className="mt-1 text-sm text-slate-500">Creators who have worked with this brand can leave a review here.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => {
            const name = review.reviewer?.name || "Creator";
            return (
              <li key={review.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start gap-3">
                  <Initial name={name} imageUrl={review.reviewer?.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <Link
                          href={creatorProfilePath(review.reviewer)}
                          className="truncate text-sm font-semibold text-slate-950 hover:underline"
                        >
                          {name}
                        </Link>
                        {review.reviewer?.specialty ? (
                          <span className="ml-2 text-xs text-slate-400">{review.reviewer.specialty}</span>
                        ) : null}
                      </div>
                      <span className="text-xs text-slate-400">{format(new Date(review.createdAt), "MMM d, yyyy")}</span>
                    </div>
                    <div className="mt-1">
                      <Stars value={review.rating} size="h-3.5 w-3.5" />
                    </div>
                    {review.comment ? (
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{review.comment}</p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
