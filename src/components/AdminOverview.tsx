"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { BookingCard } from "@/components/BookingCard";
import { Alert, Button, EmptyState, SectionTitle, Spinner } from "@/components/ui";
import { apiFetch, clearAdminToken, ClientApiError } from "@/lib/client";
import type { AdminOverviewResponse, BookingDTO } from "@/lib/types";
import { usePolling } from "@/lib/use-polling";

/** Admin Overview – live stats, active trips and recent bookings (polls every 6s). */
export function AdminOverview({ onSessionExpired }: { onSessionExpired?: (error?: ClientApiError) => void } = {}) {
  const router = useRouter();
  const fetcher = useCallback(() => apiFetch<AdminOverviewResponse>("/api/admin/overview"), []);
  const { data, error, loading, lastUpdated, refresh } = usePolling(fetcher, {
    intervalMs: 6000,
    onUnauthorized: (error) => {
      if (onSessionExpired) onSessionExpired(error);
      else {
        clearAdminToken();
        router.replace("/admin/login");
      }
    },
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function bookingAction(b: BookingDTO, action: "cancel" | "complete") {
    const text = action === "cancel" ? "Cancel this booking?" : "Mark this trip as completed?";
    if (!window.confirm(text)) return;
    setBusyId(b.id);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/bookings/${b.id}`, { method: "POST", json: { action } });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
      void refresh();
    }
  }

  if (loading && !data) {
    return (
      <div className="flex justify-center py-16 text-slate-400">
        <Spinner />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-4 py-6">
        <Alert kind="error">{error}</Alert>
        <p className="text-sm text-slate-600">The overview could not be loaded. Your session is still saved.</p>
        <Button onClick={() => void refresh()}>Retry loading overview</Button>
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{error ? `Connection problem – retrying (${error})` : "Live overview"}</span>
        <button type="button" onClick={() => void refresh()} className="font-semibold text-emerald-700">
          {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString("en-IN")}` : "Refresh"}
        </button>
      </div>

      {notice ? (
        <div className="mt-3">
          <Alert kind="error">{notice}</Alert>
        </div>
      ) : null}

      {stats ? (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="Towns" value={stats.totalTowns} tone="emerald" />
          <Stat label="Directory places" value={stats.totalListings} tone="sky" />
          <Stat label="Open requests" value={stats.openBookings} tone="amber" />
          <Stat label="Active trips" value={stats.activeTrips} tone="emerald" />
          <Stat label="Completed today" value={stats.completedToday} tone="slate" />
          <Stat label="Active drivers" value={stats.activeDrivers} tone="sky" />
          <Stat label="Total drivers" value={stats.totalDrivers} tone="slate" />
        </div>
      ) : null}

      <SectionTitle>Active Trips (locked)</SectionTitle>
      {data?.activeTrips.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {data.activeTrips.map((b) => (
            <BookingCard key={b.id} booking={b} showCustomer showDriver highlight>
              <Button size="sm" loading={busyId === b.id} onClick={() => void bookingAction(b, "complete")}>
                Mark completed
              </Button>
              <Button size="sm" variant="ghost" disabled={busyId === b.id} onClick={() => void bookingAction(b, "cancel")}>
                Cancel
              </Button>
            </BookingCard>
          ))}
        </div>
      ) : (
        <EmptyState emoji="🛣️" title="No active trips" text="Locked trips appear here with driver and customer details." />
      )}

      <SectionTitle>Recent Bookings</SectionTitle>
      {data?.recentBookings.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {data.recentBookings.map((b) => (
            <BookingCard key={b.id} booking={b} showCustomer showDriver>
              {b.status === "open" ? (
                <Button size="sm" variant="outline" loading={busyId === b.id} onClick={() => void bookingAction(b, "cancel")}>
                  Cancel stale request
                </Button>
              ) : null}
            </BookingCard>
          ))}
        </div>
      ) : (
        <EmptyState emoji="🧾" title="No bookings yet" text="Customer requests will show up here." />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "amber" | "emerald" | "slate" | "sky";
}) {
  const tones = {
    amber: "bg-amber-50 text-amber-900 ring-amber-200",
    emerald: "bg-emerald-50 text-emerald-900 ring-emerald-200",
    slate: "bg-slate-50 text-slate-900 ring-slate-200",
    sky: "bg-sky-50 text-sky-900 ring-sky-200",
  }[tone];
  return (
    <div className={`rounded-2xl p-3 ring-1 ${tones}`}>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-xs font-medium opacity-80">{label}</p>
    </div>
  );
}
