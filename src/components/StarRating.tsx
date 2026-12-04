"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Modal } from "@/components/Modal";
import { Alert, Button, Field, Input, Spinner, Textarea } from "@/components/ui";
import {
  apiFetch,
  getCustomerProfile,
  getDriverCallId,
  getOrCreateDeviceId,
  saveCustomerProfile,
  saveDriverCallId,
} from "@/lib/client";
import type {
  BookingReviewDTO,
  DriverContact,
  DriverReviewsResponse,
} from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { normalizeMobile } from "@/lib/validation";

/* -------------------------- Star visual helpers -------------------------- */

export function StarRow({
  rating,
  size = "sm",
}: {
  rating: number;
  size?: "xs" | "sm" | "md";
}) {
  const rounded = Math.round(rating);
  const cls =
    size === "xs"
      ? "text-xs"
      : size === "sm"
        ? "text-sm"
        : "text-base";
  return (
    <span className={`inline-flex items-center leading-none ${cls}`} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={star <= rounded ? "text-amber-500" : "text-slate-300"}
        >
          ★
        </span>
      ))}
    </span>
  );
}

/**
 * Compact badge displaying a driver's average star rating & total review count.
 * When `onClick` is provided, renders as an interactive button so customers can
 * tap to read recent reviews.
 */
export function DriverRatingBadge({
  averageRating,
  reviewCount,
  compact = false,
  onClick,
}: {
  averageRating: number;
  reviewCount: number;
  compact?: boolean;
  onClick?: () => void;
}) {
  const hasReviews = reviewCount > 0;
  const formattedAvg = hasReviews ? averageRating.toFixed(1) : null;

  const content = hasReviews ? (
    <>
      <span className="text-amber-500" aria-hidden="true">
        ★
      </span>
      <span className="font-bold text-slate-900 tabular-nums">{formattedAvg}</span>
      <span className="text-slate-500">
        ({reviewCount}
        {compact ? "" : ` review${reviewCount === 1 ? "" : "s"}`})
      </span>
    </>
  ) : (
    <>
      <span className="text-amber-500" aria-hidden="true">
        ☆
      </span>
      <span className="font-medium text-slate-500">
        {compact ? "New" : "New · No ratings yet"}
      </span>
    </>
  );

  const baseClass =
    "inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs ring-1 ring-amber-200/90";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} transition hover:bg-amber-100 active:scale-[0.98]`}
      >
        {content}
      </button>
    );
  }

  return <span className={baseClass}>{content}</span>;
}

/* ------------------------- Rating Submit Modal --------------------------- */

const RATING_LABELS: Record<number, { en: string; ml: string }> = {
  1: { en: "Poor", ml: "മോശം" },
  2: { en: "Fair", ml: "ശരാശരി" },
  3: { en: "Good", ml: "നല്ലത്" },
  4: { en: "Very Good", ml: "വളരെ നല്ലത്" },
  5: { en: "Excellent", ml: "മികച്ചത്" },
};

const QUICK_HIGHLIGHTS: Array<{
  stars: 3 | 4 | 5;
  title: string;
  ml: string;
  badgeClass: string;
  activeClass: string;
}> = [
  {
    stars: 3,
    title: "3★ Good",
    ml: "നല്ലത്",
    badgeClass: "border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100",
    activeClass: "border-amber-500 bg-amber-500 text-white shadow-sm ring-2 ring-amber-200",
  },
  {
    stars: 4,
    title: "4★ Very Good",
    ml: "വളരെ നല്ലത്",
    badgeClass: "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100",
    activeClass: "border-emerald-600 bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200",
  },
  {
    stars: 5,
    title: "5★ Excellent",
    ml: "മികച്ചത്",
    badgeClass: "border-amber-300 bg-gradient-to-br from-amber-50 to-yellow-100 text-amber-950 hover:from-amber-100 hover:to-yellow-200",
    activeClass: "border-amber-500 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md ring-2 ring-amber-300",
  },
];

const QUICK_TAGS = [
  "On time",
  "Polite driver",
  "Safe driving",
  "Clean vehicle",
  "Fair fare",
];

export type RateDriverTarget =
  | {
      source: "booking";
      bookingId: string;
      bookingRef: string;
      driver: Pick<DriverContact, "id" | "name" | "vehicleNumber">;
      existingReview?: BookingReviewDTO | null;
    }
  | {
      source: "call";
      driver: Pick<DriverContact, "id" | "name" | "vehicleNumber">;
      callId?: string | null;
      existingReview?: BookingReviewDTO | null;
    };

export type ReviewSavedPayload = {
  review: BookingReviewDTO;
  driverStats: {
    driverId: number;
    averageRating: number;
    reviewCount: number;
  };
  updated: boolean;
};

export function RateDriverModal({
  open,
  target,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  target: RateDriverTarget | null;
  onClose: () => void;
  onSubmitted: (payload: ReviewSavedPayload) => void;
}) {
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState("");
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [isUpdatingExisting, setIsUpdatingExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !target) return;
    setError(null);
    const profile = getCustomerProfile();
    setMobile(profile.mobile);
    setName(profile.name);

    if (target.existingReview) {
      setRating(target.existingReview.rating);
      setComment(target.existingReview.comment ?? "");
      setIsUpdatingExisting(true);
      return;
    }

    setRating(5);
    setComment("");
    setIsUpdatingExisting(false);

    // For call reviews, check if this device already rated this driver recently
    if (target.source === "call") {
      const deviceId = getOrCreateDeviceId();
      if (!deviceId) return;
      let cancelled = false;
      setLoadingExisting(true);
      apiFetch<DriverReviewsResponse>(
        `/api/drivers/${target.driver.id}/reviews?deviceId=${encodeURIComponent(deviceId)}`,
      )
        .then((res) => {
          if (cancelled) return;
          if (res.myRecentCallReview) {
            setRating(res.myRecentCallReview.rating);
            setComment(res.myRecentCallReview.comment ?? "");
            setIsUpdatingExisting(true);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setLoadingExisting(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [open, target]);

  if (!target) return null;

  function appendTag(tag: string) {
    setComment((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      const next = `${trimmed}, ${tag}`;
      return next.length <= 500 ? next : prev;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError(null);

    if (rating < 1 || rating > 5) {
      setError("Please select a star rating from 1 to 5.");
      return;
    }

    const deviceId = getOrCreateDeviceId();

    if (target.source === "call") {
      const normalized = normalizeMobile(mobile);
      if (!normalized) {
        setError("Please enter your valid 10-digit mobile number.");
        return;
      }
      saveCustomerProfile({ mobile: normalized, name: name.trim() });
    }

    setSubmitting(true);
    try {
      const body =
        target.source === "booking"
          ? {
              source: "booking" as const,
              bookingId: target.bookingId,
              rating,
              comment: comment.trim() || null,
              deviceId,
            }
          : {
              source: "call" as const,
              driverId: target.driver.id,
              callId: target.callId ?? getDriverCallId(target.driver.id),
              customerMobile: mobile,
              customerName: name.trim() || null,
              rating,
              comment: comment.trim() || null,
              deviceId,
            };

      const res = await apiFetch<ReviewSavedPayload & { callId?: string }>(
        "/api/reviews",
        {
          method: "POST",
          json: body,
        },
      );

      if (target.source === "call" && res.callId) {
        saveDriverCallId(target.driver.id, res.callId);
      }

      onSubmitted(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit rating");
    } finally {
      setSubmitting(false);
    }
  }

  const labelInfo = RATING_LABELS[rating] ?? RATING_LABELS[5];

  return (
    <Modal
      open={open}
      title={isUpdatingExisting ? "Update Your Rating" : "Rate Driver · റേറ്റിംഗ് നൽകാം"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Driver summary */}
        <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-bold text-slate-900">{target.driver.name}</p>
              <p className="mt-0.5 inline-block rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                {target.driver.vehicleNumber}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              {target.source === "booking"
                ? `Trip #${target.bookingRef}`
                : "📞 Phone Call"}
            </span>
          </div>
        </div>

        {loadingExisting ? (
          <div className="flex justify-center py-2 text-slate-400">
            <Spinner className="h-4 w-4" />
          </div>
        ) : null}

        {/* Highlighted Quick Select for 3★, 4★, 5★ */}
        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Quick Rating · വേഗത്തിൽ തിരഞ്ഞെടുക്കാം
          </span>
          <div className="grid grid-cols-3 gap-2">
            {QUICK_HIGHLIGHTS.map((q) => {
              const active = rating === q.stars;
              return (
                <button
                  key={q.stars}
                  type="button"
                  onClick={() => setRating(q.stars)}
                  aria-pressed={active}
                  className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition active:scale-[0.98] ${
                    active ? q.activeClass : q.badgeClass
                  }`}
                >
                  <span className="text-sm font-extrabold leading-tight">
                    {q.title}
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] font-medium ${
                      active ? "text-white/95" : "opacity-80"
                    }`}
                  >
                    {q.ml}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full 1 to 5 Interactive Star Picker */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
          <div
            className="flex items-center justify-center gap-2"
            role="radiogroup"
            aria-label="Star rating from 1 to 5"
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= rating;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} star${star === 1 ? "" : "s"}`}
                  onClick={() => setRating(star)}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl text-3xl transition active:scale-90 ${
                    active
                      ? "bg-amber-50 text-amber-500 ring-1 ring-amber-200"
                      : "text-slate-300 hover:bg-slate-50 hover:text-slate-400"
                  }`}
                >
                  ★
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm font-bold text-slate-800">
            {rating} / 5 — {labelInfo.en}{" "}
            <span className="font-normal text-slate-500">({labelInfo.ml})</span>
          </p>
        </div>

        {/* Quick feedback tags + optional review comment */}
        <div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => appendTag(tag)}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800 active:scale-95"
              >
                + {tag}
              </button>
            ))}
          </div>
          <Field label="Short Review / Feedback" hint="അഭിപ്രായം (up to 500 characters)">
            <Textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was your trip or call experience? (Optional)"
              maxLength={500}
            />
          </Field>
        </div>

        {/* Customer details for direct phone call ratings */}
        {target.source === "call" ? (
          <div className="space-y-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <Field
              label="Your Mobile Number"
              required
              hint="Used only to link your call rating & prevent duplicate spam (not shown publicly)"
            >
              <Input
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                maxLength={15}
                required
              />
            </Field>
            <Field label="Your Name">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={120}
              />
            </Field>
          </div>
        ) : null}

        {isUpdatingExisting ? (
          <p className="text-xs text-amber-800">
            ℹ️ You already rated this {target.source === "booking" ? "trip" : "driver recently"}.
            Submitting will update your existing rating.
          </p>
        ) : null}

        {error ? <Alert kind="error">{error}</Alert> : null}

        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={submitting}>
            {isUpdatingExisting ? "Update Rating" : "Submit Rating ★"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------ View Driver Reviews Modal ---------------------- */

export function DriverReviewsModal({
  open,
  driver,
  onClose,
  onRateClick,
}: {
  open: boolean;
  driver: DriverContact | null;
  onClose: () => void;
  onRateClick?: (driver: DriverContact) => void;
}) {
  const [data, setData] = useState<DriverReviewsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !driver) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const deviceId = getOrCreateDeviceId();
    apiFetch<DriverReviewsResponse>(
      `/api/drivers/${driver.id}/reviews?deviceId=${encodeURIComponent(deviceId)}`,
    )
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load reviews");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, driver]);

  if (!driver) return null;

  const avg = data?.averageRating ?? driver.averageRating;
  const count = data?.reviewCount ?? driver.reviewCount;

  return (
    <Modal
      open={open}
      title={`Reviews · ${driver.name}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                {count > 0 ? avg.toFixed(1) : "—"}
              </span>
              <StarRow rating={avg} size="md" />
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {count > 0
                ? `Based on ${count} customer review${count === 1 ? "" : "s"}`
                : "No ratings yet — be the first to rate!"}
            </p>
          </div>
          {onRateClick ? (
            <Button
              size="sm"
              onClick={() => {
                onClose();
                onRateClick(driver);
              }}
            >
              ★ Rate Driver
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div className="flex justify-center py-8 text-slate-400">
            <Spinner />
          </div>
        ) : error ? (
          <Alert kind="error">{error}</Alert>
        ) : data && data.reviews.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No customer feedback submitted for {driver.name} yet.
          </p>
        ) : (
          <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {data?.reviews.map((r) => (
              <li
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StarRow rating={r.rating} size="sm" />
                    <span className="text-xs font-bold text-slate-800">
                      {r.customerName}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {r.source === "booking" ? "Booked Trip" : "Phone Call"}
                  </span>
                </div>
                {r.comment ? (
                  <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>
                ) : null}
                <p className="mt-1 text-[11px] text-slate-400">
                  {timeAgo(r.updatedAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
