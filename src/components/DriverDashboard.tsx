"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { BookingCard } from "@/components/BookingCard";
import { Modal } from "@/components/Modal";
import { DriverRatingBadge, DriverReviewsModal } from "@/components/StarRating";
import {
  Alert,
  AppShell,
  Button,
  EmptyState,
  SectionTitle,
  Spinner,
} from "@/components/ui";
import { getCategory } from "@/lib/categories";
import { ClientApiError, apiFetch, clearDriverToken } from "@/lib/client";
import type { BookingDTO, DriverRequestsResponse, DriverSessionDTO } from "@/lib/types";
import { usePolling } from "@/lib/use-polling";

/**
 * Driver Dashboard
 *  - polls /api/driver/requests every 3s (open requests in MY category only)
 *  - Enforces Sequential Trip Lock:
 *      * When a driver locks a trip, it is marked "Active / Locked"
 *      * While a trip is Active / Locked, the driver CANNOT lock a second trip
 *      * Attempting to lock another trip blocks the action and prompts the
 *        driver to complete their current active trip first
 *      * Marking the active trip as "Completed" (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി)
 *        immediately unlocks the ability to accept the next available trip
 */
export function DriverDashboard({ initialDriver }: { initialDriver: DriverSessionDTO }) {
  const router = useRouter();
  const category = getCategory(initialDriver.vehicleCategory);
  const activeSectionRef = useRef<HTMLDivElement | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: "error" | "success" | "info" | "warning";
    text: string;
  } | null>(null);
  const [pulseActive, setPulseActive] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    booking: BookingDTO;
    action: "complete" | "release";
  } | null>(null);
  const [showReviewsModal, setShowReviewsModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const goToLogin = useCallback(() => {
    clearDriverToken();
    router.replace("/driver/login");
  }, [router]);

  const fetcher = useCallback(
    () => apiFetch<DriverRequestsResponse>("/api/driver/requests"),
    [],
  );
  const { data, error, loading, lastUpdated, refresh, setData } = usePolling(fetcher, {
    intervalMs: 3000,
    onUnauthorized: goToLogin,
  });

  const activeTrip = data?.active[0] ?? null;
  const hasActiveTrip = Boolean(activeTrip);

  // Vibrate when a brand-new request arrives (mobile browsers that support it).
  const seenIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const current = new Set(data.open.map((b) => b.id));
    if (seenIds.current) {
      const fresh = data.open.some((b) => !seenIds.current?.has(b.id));
      if (fresh && typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate?.([120, 60, 120]);
        } catch {
          /* ignore */
        }
      }
    }
    seenIds.current = current;
  }, [data]);

  // Auto-dismiss notices.
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6500);
    return () => window.clearTimeout(t);
  }, [notice]);

  function focusActiveTrip(customMessage?: string) {
    const ref = activeTrip ? `#${activeTrip.ref}` : "your current trip";
    setNotice({
      kind: "warning",
      text:
        customMessage ??
        `You already have an Active / Locked trip (${ref}). Please mark it as Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി) first before accepting another trip.`,
    });
    setPulseActive(true);
    window.setTimeout(() => setPulseActive(false), 2200);
    if (activeSectionRef.current) {
      activeSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function acceptAndLock(booking: BookingDTO) {
    // Client-side sequential trip lock check: block and prompt driver clearly
    if (hasActiveTrip) {
      focusActiveTrip();
      return;
    }

    setBusyId(booking.id);
    setNotice(null);
    try {
      const { booking: locked } = await apiFetch<{ booking: BookingDTO }>(
        `/api/driver/requests/${booking.id}/accept`,
        { method: "POST" },
      );
      // Optimistically move the card into "My Active Trip".
      setData((prev) =>
        prev
          ? {
              ...prev,
              open: prev.open.filter((b) => b.id !== booking.id),
              active: [locked, ...prev.active],
            }
          : prev,
      );
      setNotice({
        kind: "success",
        text: `Trip #${locked.ref} is now Active / Locked! Call the customer, and tap "Complete Trip (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി)" once finished.`,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const isActiveTripBlock =
        err instanceof ClientApiError && err.code === "DRIVER_HAS_ACTIVE_TRIP";

      if (isActiveTripBlock) {
        focusActiveTrip(err.message);
      } else {
        setNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not lock this order",
        });
        // Only remove the card from Open Requests when the booking itself is unavailable
        setData((prev) =>
          prev ? { ...prev, open: prev.open.filter((b) => b.id !== booking.id) } : prev,
        );
      }
    } finally {
      setBusyId(null);
      void refresh();
    }
  }

  async function executeTripAction(booking: BookingDTO, action: "complete" | "release") {
    setBusyId(booking.id);
    setConfirmAction(null);
    try {
      const { booking: updated } = await apiFetch<{ booking: BookingDTO }>(
        `/api/driver/trips/${booking.id}`,
        {
          method: "POST",
          json: { action },
        },
      );

      // Optimistically unlock the driver right away
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          active: prev.active.filter((b) => b.id !== booking.id),
          recent:
            action === "complete"
              ? [updated, ...prev.recent].slice(0, 10)
              : prev.recent,
        };
      });

      setNotice({
        kind: "success",
        text:
          action === "complete"
            ? `Trip #${booking.ref} marked as Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി)! You can now accept your next trip.`
            : "Order released back to other drivers. You can now accept another trip.",
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Action failed",
      });
    } finally {
      setBusyId(null);
      void refresh();
    }
  }

  async function logout() {
    if (
      !window.confirm(
        "Log out from this device? You will need your password to log in again.",
      )
    )
      return;
    setLoggingOut(true);
    try {
      await apiFetch("/api/driver/logout", { method: "POST" });
    } finally {
      goToLogin();
    }
  }

  const driver = data?.driver ?? initialDriver;

  return (
    <AppShell
      title={driver.name}
      back="/"
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>
            {category?.emoji} {category?.name} · {driver.vehicleNumber}
            {driver.townName ? ` · 📍 ${driver.townName}` : ""}
          </span>
        </span>
      }
      right={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void logout()}
          loading={loggingOut}
        >
          Logout
        </Button>
      }
    >
      {/* Status & Driver Rating bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs text-slate-200">
        <span className="inline-flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                error ? "bg-rose-400" : "bg-emerald-400"
              }`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                error ? "bg-rose-500" : "bg-emerald-500"
              }`}
            />
          </span>
          {error ? "Reconnecting…" : "Live"} ·{" "}
          <strong className="text-white">{category?.name}</strong>
        </span>
        <div className="flex items-center gap-2">
          <DriverRatingBadge
            averageRating={driver.averageRating}
            reviewCount={driver.reviewCount}
            compact
            onClick={() => setShowReviewsModal(true)}
          />
          <button
            type="button"
            onClick={() => void refresh()}
            className="font-semibold text-emerald-300"
          >
            {lastUpdated ? lastUpdated.toLocaleTimeString("en-IN") : "Refresh"}
          </button>
        </div>
      </div>

      {notice ? (
        <div className="mt-3">
          <Alert kind={notice.kind}>{notice.text}</Alert>
        </div>
      ) : null}

      {/* My Active Trip */}
      <div ref={activeSectionRef}>
        <SectionTitle
          right={
            data?.active.length ? (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                Active / Locked
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Ready for next trip
              </span>
            )
          }
        >
          My Active Trip
        </SectionTitle>

        {loading && !data ? (
          <div className="flex justify-center py-6 text-slate-400">
            <Spinner />
          </div>
        ) : data?.active.length ? (
          <div className="space-y-3">
            {data.active.map((b) => (
              <div
                key={b.id}
                className={`transition duration-300 ${
                  pulseActive ? "rounded-2xl ring-4 ring-amber-400" : ""
                }`}
              >
                <div className="mb-[-12px] rounded-t-2xl bg-emerald-700 px-4 pb-5 pt-2.5 text-xs font-bold text-white">
                  🟢 Active / Locked Trip · Complete this trip to unlock the next request
                </div>
                <BookingCard
                  booking={b}
                  showCustomer
                  highlight
                  statusLabelOverride="Active / Locked"
                >
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={busyId === b.id}
                    onClick={() => setConfirmAction({ booking: b, action: "complete" })}
                  >
                    ✓ Complete Trip · ട്രിപ്പ് കംപ്ലീറ്റ് ആയി
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-slate-500"
                    disabled={busyId === b.id}
                    onClick={() => setConfirmAction({ booking: b, action: "release" })}
                  >
                    Cannot make it? Release order to other drivers
                  </Button>
                </BookingCard>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500 ring-1 ring-slate-200">
            No active locked trip. You are free to accept a request below.
          </p>
        )}
      </div>

      {/* Open requests */}
      <SectionTitle
        right={
          data ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
              {data.open.length}
            </span>
          ) : null
        }
      >
        Open {category?.name} Requests
      </SectionTitle>

      {hasActiveTrip && (data?.open.length ?? 0) > 0 ? (
        <div className="mb-3">
          <Alert kind="warning">
            <strong>🔒 Active trip in progress (#{activeTrip?.ref}):</strong>{" "}
            Mark your current trip as{" "}
            <strong>Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി)</strong> above before
            locking another trip.
          </Alert>
        </div>
      ) : null}

      {data && data.open.length === 0 ? (
        <EmptyState
          emoji={category?.emoji ?? "🚖"}
          title="No open requests right now"
          text="New requests appear here automatically – keep this screen open."
        />
      ) : (
        <div className="space-y-3">
          {data?.open.map((b) => (
            <BookingCard key={b.id} booking={b}>
              <Button
                variant={hasActiveTrip ? "outline" : "success"}
                size="lg"
                className={`w-full ${
                  hasActiveTrip
                    ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                    : ""
                }`}
                loading={busyId === b.id}
                disabled={busyId !== null && busyId !== b.id}
                onClick={() => void acceptAndLock(b)}
              >
                {hasActiveTrip
                  ? "🔒 Complete Active Trip First · Accept Locked"
                  : "🔒 Accept & Lock Order"}
              </Button>
              <p className="w-full text-center text-[11px] text-slate-500">
                {hasActiveTrip
                  ? "Finish your current active trip above to unlock accepting this request."
                  : "Customer phone number is revealed after you lock the order."}
              </p>
            </BookingCard>
          ))}
        </div>
      )}

      {/* Recent completed */}
      {data?.recent.length ? (
        <>
          <SectionTitle>Recently Completed</SectionTitle>
          <div className="space-y-3 opacity-85">
            {data.recent.map((b) => (
              <BookingCard key={b.id} booking={b} showCustomer />
            ))}
          </div>
        </>
      ) : null}

      {/* Confirmation modal for Complete Trip / Release Order */}
      <Modal
        open={confirmAction !== null}
        title={
          confirmAction?.action === "complete"
            ? "Complete Trip · ട്രിപ്പ് കംപ്ലീറ്റ് ആയി"
            : "Release Order?"
        }
        onClose={() => setConfirmAction(null)}
      >
        {confirmAction ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200">
              <p className="font-bold text-slate-900">
                Trip #{confirmAction.booking.ref}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                📍 {confirmAction.booking.pickupLocation} → 🏁{" "}
                {confirmAction.booking.dropLocation}
              </p>
            </div>
            <p className="text-sm text-slate-600">
              {confirmAction.action === "complete"
                ? "Mark this trip as Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി)? Once completed, you will immediately be able to accept your next available trip."
                : "Release this order back to other active drivers? Customer contact details will be hidden again."}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={confirmAction.action === "complete" ? "primary" : "danger"}
                className="flex-1"
                loading={busyId === confirmAction.booking.id}
                onClick={() =>
                  void executeTripAction(
                    confirmAction.booking,
                    confirmAction.action,
                  )
                }
              >
                {confirmAction.action === "complete"
                  ? "✓ Mark Completed"
                  : "Release Order"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <DriverReviewsModal
        open={showReviewsModal}
        driver={driver}
        onClose={() => setShowReviewsModal(false)}
      />
    </AppShell>
  );
}
