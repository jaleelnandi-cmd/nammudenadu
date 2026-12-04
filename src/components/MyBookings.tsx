"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { BookingCard } from "@/components/BookingCard";
import {
  DriverReviewsModal,
  RateDriverModal,
  type RateDriverTarget,
  type ReviewSavedPayload,
} from "@/components/StarRating";
import { Alert, Button, EmptyState, Spinner, buttonClass } from "@/components/ui";
import { apiFetch, getSavedBookingIds, removeBookingId } from "@/lib/client";
import type { BookingDTO, DriverContact } from "@/lib/types";
import { usePolling } from "@/lib/use-polling";

type TrackResponse = { bookings: BookingDTO[]; serverTime: string };

/**
 * Customer Tracking – subscribes (polls every 4s) to the bookings whose IDs
 * are stored on this device. No login required. Customers can also submit or
 * update a 1..5 star rating & review for the accepted driver.
 */
export function MyBookings() {
  const [ids, setIds] = useState<string[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [rateTarget, setRateTarget] = useState<RateDriverTarget | null>(null);
  const [reviewsDriver, setReviewsDriver] = useState<DriverContact | null>(null);

  useEffect(() => {
    setIds(getSavedBookingIds());
  }, []);

  const key = ids?.join(",") ?? "";
  const fetcher = useCallback(
    () => apiFetch<TrackResponse>(`/api/bookings/track?ids=${encodeURIComponent(key)}`),
    [key],
  );

  const { data, setData, error, loading, lastUpdated, refresh } = usePolling(fetcher, {
    intervalMs: 4000,
    key,
    enabled: ids !== null && ids.length > 0,
  });

  async function cancel(id: string) {
    if (!window.confirm("Cancel this booking request?")) return;
    setBusyId(id);
    setActionError(null);
    try {
      await apiFetch(`/api/bookings/${id}/cancel`, { method: "POST" });
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel");
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  function remove(id: string) {
    removeBookingId(id);
    setIds(getSavedBookingIds());
  }

  function openBookingRating(b: BookingDTO) {
    if (!b.driver) return;
    setRateTarget({
      source: "booking",
      bookingId: b.id,
      bookingRef: b.ref,
      driver: b.driver,
      existingReview: b.review,
    });
  }

  function handleReviewSubmitted(payload: ReviewSavedPayload) {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        bookings: prev.bookings.map((b) => {
          const updatedDriver =
            b.driver && b.driver.id === payload.driverStats.driverId
              ? {
                  ...b.driver,
                  averageRating: payload.driverStats.averageRating,
                  reviewCount: payload.driverStats.reviewCount,
                }
              : b.driver;

          if (
            rateTarget?.source === "booking" &&
            b.id === rateTarget.bookingId
          ) {
            return {
              ...b,
              driver: updatedDriver,
              review: payload.review,
            };
          }
          return { ...b, driver: updatedDriver };
        }),
      };
    });
    setActionSuccess(
      payload.updated
        ? "Your driver rating has been updated!"
        : "Thank you for rating your driver! നന്ദി 🙏",
    );
    window.setTimeout(() => setActionSuccess(null), 4500);
    void refresh();
  }

  if (ids === null) {
    return (
      <div className="flex justify-center py-16 text-slate-400">
        <Spinner />
      </div>
    );
  }

  if (ids.length === 0) {
    return (
      <EmptyState
        emoji="🧾"
        title="No bookings on this phone yet"
        text="When you book a vehicle, it will appear here so you can see which driver accepted."
        action={
          <Link href="/nattu-vandi" className={buttonClass("primary")}>
            Book a vehicle
          </Link>
        }
      />
    );
  }

  // Order: open & accepted trips first, finished ones after.
  const bookings = [...(data?.bookings ?? [])].sort((a, b) => {
    const rank = (s: BookingDTO["status"]) =>
      s === "locked" ? 0 : s === "open" ? 1 : s === "completed" ? 2 : 3;
    return rank(a.status) - rank(b.status);
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
          </span>
          Live updates
          {lastUpdated ? ` · ${lastUpdated.toLocaleTimeString("en-IN")}` : ""}
        </span>
        <button type="button" onClick={() => void refresh()} className="font-semibold text-emerald-700">
          Refresh
        </button>
      </div>

      {error ? <Alert kind="warning">Connection problem – retrying… ({error})</Alert> : null}
      {actionError ? <Alert kind="error">{actionError}</Alert> : null}
      {actionSuccess ? <Alert kind="success">{actionSuccess}</Alert> : null}

      {loading && !data ? (
        <div className="flex justify-center py-10 text-slate-400">
          <Spinner />
        </div>
      ) : null}

      {bookings.map((b) => {
        const canRate =
          Boolean(b.driver) && (b.status === "locked" || b.status === "completed");
        const needsCompletedRating =
          b.status === "completed" && Boolean(b.driver) && !b.review;

        return (
          <div key={b.id}>
            {b.status === "open" ? (
              <div className="mb-[-12px] rounded-t-2xl bg-amber-500 px-4 pb-5 pt-2.5 text-sm font-semibold text-white">
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-4 w-4" />
                  Waiting for a nearby driver to accept…
                </span>
              </div>
            ) : null}
            {b.status === "locked" ? (
              <div className="mb-[-12px] rounded-t-2xl bg-emerald-600 px-4 pb-5 pt-2.5 text-sm font-semibold text-white">
                🎉 Driver accepted! Call to ask where they have reached.
              </div>
            ) : null}
            {needsCompletedRating ? (
              <div className="mb-[-12px] rounded-t-2xl bg-amber-500 px-4 pb-5 pt-2.5 text-sm font-semibold text-white">
                ⭐ Trip completed! Rate your ride with {b.driver?.name}
              </div>
            ) : null}

            <BookingCard
              booking={b}
              showDriver
              highlight={b.status === "locked" || needsCompletedRating}
            >
              {b.status === "open" ? (
                <Button
                  variant="outline"
                  size="sm"
                  loading={busyId === b.id}
                  onClick={() => void cancel(b.id)}
                >
                  Cancel request
                </Button>
              ) : null}

              {canRate ? (
                <Button
                  variant={needsCompletedRating ? "primary" : "outline"}
                  size="sm"
                  onClick={() => openBookingRating(b)}
                >
                  {b.review
                    ? `★ Edit Rating (${b.review.rating}/5)`
                    : "★ Rate Driver · റേറ്റിംഗ് നൽകാം"}
                </Button>
              ) : null}

              {b.driver && b.driver.reviewCount > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setReviewsDriver(b.driver)}
                >
                  Reviews ({b.driver.reviewCount})
                </Button>
              ) : null}

              {b.status !== "open" && b.status !== "locked" ? (
                <Link href={`/category/${b.category}/book`} className={buttonClass("outline", "sm")}>
                  Book again
                </Link>
              ) : null}

              {b.status === "completed" || b.status === "cancelled" ? (
                <Button variant="ghost" size="sm" onClick={() => remove(b.id)}>
                  Remove from list
                </Button>
              ) : null}
            </BookingCard>
          </div>
        );
      })}

      {data && bookings.length < ids.length ? (
        <p className="text-center text-xs text-slate-400">
          Some older references could not be found and were skipped.
        </p>
      ) : null}

      <RateDriverModal
        open={rateTarget !== null}
        target={rateTarget}
        onClose={() => setRateTarget(null)}
        onSubmitted={handleReviewSubmitted}
      />

      <DriverReviewsModal
        open={reviewsDriver !== null}
        driver={reviewsDriver}
        onClose={() => setReviewsDriver(null)}
      />
    </div>
  );
}
