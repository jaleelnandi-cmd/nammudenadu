"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, EmptyState, SectionTitle, Spinner } from "@/components/ui";
import { apiFetch, ClientApiError } from "@/lib/client";
import type { AdminOverviewResponse } from "@/lib/types";

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "slate" | "sky" | "emerald" | "amber";
}) {
  const toneClass: Record<typeof tone, string> = {
    slate: "bg-slate-50 text-slate-900 ring-slate-200",
    sky: "bg-sky-50 text-sky-900 ring-sky-200",
    emerald: "bg-emerald-50 text-emerald-900 ring-emerald-200",
    amber: "bg-amber-50 text-amber-900 ring-amber-200",
  };
  return (
    <div className={`rounded-2xl p-4 ring-1 ${toneClass[tone]}`}>
      <div className="text-xs font-semibold opacity-75">{label}</div>
      <div className="mt-1 text-2xl font-extrabold">{value}</div>
    </div>
  );
}

export function AdminOverview({
  onSessionExpired,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
}) {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<AdminOverviewResponse>("/api/admin/overview");
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load overview");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!data && !error) {
    return (
      <div className="flex justify-center py-12 text-slate-400">
        <Spinner />
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="space-y-6">
      {error ? <Alert kind="error">{error}</Alert> : null}

      {stats ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Total drivers" value={stats.totalDrivers} tone="slate" />
          <StatCard label="Active drivers" value={stats.activeDrivers} tone="sky" />
          <StatCard label="Total towns" value={stats.totalTowns} tone="emerald" />
          <StatCard label="Total listings" value={stats.totalListings} tone="amber" />
        </div>
      ) : null}

      <SectionTitle>Directory Status</SectionTitle>
      <EmptyState
        emoji="📍"
        title="Directory & Services Active"
        text="Manage towns, global & town-specific listings, service providers, and promo popups from the tabs above."
      />
    </div>
  );
}
