"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, EmptyState, SectionTitle, Spinner } from "@/components/ui";
import { apiFetch, clearDriverToken } from "@/lib/client";
import type { DriverSessionDTO } from "@/lib/types";

export function DriverDashboard({
  initialDriver,
  onLogout,
}: {
  initialDriver: DriverSessionDTO;
  onLogout: () => void;
}) {
  const [driver, setDriver] = useState<DriverSessionDTO>(initialDriver);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ driver?: DriverSessionDTO }>("/api/driver/session");
      if (res.driver) setDriver(res.driver);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh driver session");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setDriver(initialDriver);
  }, [initialDriver]);

  function handleSignOut() {
    clearDriverToken();
    onLogout();
  }

  return (
    <div className="space-y-5">
      {error ? <Alert kind="error">{error}</Alert> : null}
      <SectionTitle>Driver Profile</SectionTitle>
      {loading ? (
        <div className="flex justify-center py-8 text-slate-400">
          <Spinner />
        </div>
      ) : (
        <EmptyState
          emoji="🚖"
          title={driver.name}
          text={driver.mobile ? `Mobile: ${driver.mobile}` : "Driver account active."}
        />
      )}
      <button
        type="button"
        onClick={handleSignOut}
        className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        Sign out
      </button>
    </div>
  );
}
