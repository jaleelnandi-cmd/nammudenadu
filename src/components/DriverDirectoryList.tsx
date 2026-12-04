"use client";

import { useState } from "react";

import {
  DriverRatingBadge,
  DriverReviewsModal,
  RateDriverModal,
  type RateDriverTarget,
  type ReviewSavedPayload,
} from "@/components/StarRating";
import { Alert, Button, MobileText, buttonClass } from "@/components/ui";
import type { CategoryMeta } from "@/lib/categories";
import {
  apiFetch,
  getCustomerProfile,
  getDriverCallId,
  getOrCreateDeviceId,
  saveDriverCallId,
} from "@/lib/client";
import type { DriverContact } from "@/lib/types";
import { telHref } from "@/lib/utils";

/**
 * Interactive Driver Directory list:
 *  - Displays each driver's live average star rating & total review count
 *  - Tapping the rating badge opens recent verified customer reviews
 *  - Tapping "Call" opens the phone dialer immediately AND logs a call record
 *    in the background so the customer can submit a linked post-call rating
 *  - Tapping "★ Rate Driver" opens the 1-5 star rating modal (with quick 3★/4★/5★)
 */
export function DriverDirectoryList({
  category,
  initialDrivers,
}: {
  category: CategoryMeta;
  initialDrivers: DriverContact[];
}) {
  const [drivers, setDrivers] = useState<DriverContact[]>(initialDrivers);
  const [calledDriverId, setCalledDriverId] = useState<number | null>(null);
  const [rateTarget, setRateTarget] = useState<RateDriverTarget | null>(null);
  const [reviewsDriver, setReviewsDriver] = useState<DriverContact | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function handleCallClick(d: DriverContact) {
    setCalledDriverId(d.id);
    const deviceId = getOrCreateDeviceId();
    const profile = getCustomerProfile();

    // Non-blocking background call record so dialer opens instantaneously
    void apiFetch<{ callId: string }>(`/api/drivers/${d.id}/call`, {
      method: "POST",
      json: {
        deviceId,
        customerMobile: profile.mobile || null,
        customerName: profile.name || null,
      },
    })
      .then((res) => {
        if (res.callId) saveDriverCallId(d.id, res.callId);
      })
      .catch(() => undefined);
  }

  function openCallRating(d: DriverContact) {
    setRateTarget({
      source: "call",
      driver: d,
      callId: getDriverCallId(d.id),
    });
  }

  function handleReviewSubmitted(payload: ReviewSavedPayload) {
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === payload.driverStats.driverId
          ? {
              ...d,
              averageRating: payload.driverStats.averageRating,
              reviewCount: payload.driverStats.reviewCount,
            }
          : d,
      ),
    );
    setToast(
      payload.updated
        ? "Thank you! Your rating has been updated."
        : "Thank you for rating! നന്ദി 🙏",
    );
    window.setTimeout(() => setToast(null), 4500);
  }

  return (
    <>
      {toast ? (
        <div className="mb-3">
          <Alert kind="success">{toast}</Alert>
        </div>
      ) : null}

      <ul className="space-y-2.5">
        {drivers.map((d, idx) => {
          const firstName = d.name.split(" ")[0];
          const justCalled = calledDriverId === d.id;
          const alternating =
            idx % 2 === 0
              ? "border-slate-200 bg-white"
              : "border-blue-200 bg-[#EFF6FF]";
          return (
            <li
              key={d.id}
              className={`rounded-2xl border p-4 shadow-sm ${alternating}`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${category.gradient} text-lg font-extrabold text-white`}
                  aria-hidden="true"
                >
                  {d.name.trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="truncate text-base font-bold text-slate-900">
                      {d.name}
                    </p>
                    <DriverRatingBadge
                      averageRating={d.averageRating}
                      reviewCount={d.reviewCount}
                      onClick={() => setReviewsDriver(d)}
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <p className="inline-block rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-white">
                      {d.vehicleNumber}
                    </p>
                    {d.townName ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                        📍 {d.townName}
                      </span>
                    ) : null}
                  </div>
                  {d.vehicleNotes ? (
                    <p className="mt-1 text-sm text-slate-600">{d.vehicleNotes}</p>
                  ) : null}
                  <p className="mt-1 text-sm text-slate-700">
                    <MobileText mobile={d.mobile} />
                  </p>
                </div>
              </div>

              {justCalled ? (
                <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                  Called <strong>{firstName}</strong>? Share a quick star rating after your call or ride!
                </div>
              ) : null}

              <div className="mt-3 flex gap-2">
                <a
                  href={telHref(d.mobile)}
                  onClick={() => handleCallClick(d)}
                  className={buttonClass("success", "lg", "flex-1")}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25c1.1.37 2.3.57 3.6.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.3.2 2.5.57 3.6a1 1 0 01-.25 1L6.6 10.8z" />
                  </svg>
                  Call {firstName}
                </a>
                <Button
                  type="button"
                  variant={justCalled ? "primary" : "outline"}
                  size="lg"
                  onClick={() => openCallRating(d)}
                  className="shrink-0 px-3.5"
                >
                  ★ Rate
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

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
        onRateClick={(d) => openCallRating(d)}
      />
    </>
  );
}
