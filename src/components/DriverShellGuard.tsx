"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { DriverDashboard } from "@/components/DriverDashboard";
import { AppShell, Spinner } from "@/components/ui";
import {
  apiFetch,
  clearDriverToken,
  getCachedDriverIdentity,
  getDriverToken,
  saveDriverToken,
} from "@/lib/client";
import type { DriverSessionDTO } from "@/lib/types";

/**
 * Protects `/driver`:
 *  - Renders immediately when `initialDriver` is resolved from the cookie on SSR
 *    or when `getCachedDriverIdentity()` is available from client login.
 *  - Verifies `vt_driver_token` via `GET /api/driver/me` when third-party cookies
 *    are blocked (e.g. cross-origin preview iframe).
 */
export function DriverShellGuard({
  initialDriver,
}: {
  initialDriver: DriverSessionDTO | null;
}) {
  const router = useRouter();
  const [driver, setDriver] = useState<DriverSessionDTO | null>(
    () => initialDriver ?? getCachedDriverIdentity(),
  );
  const [checking, setChecking] = useState<boolean>(
    () => initialDriver === null && getCachedDriverIdentity() === null,
  );

  useEffect(() => {
    if (initialDriver) {
      setDriver(initialDriver);
      setChecking(false);
      return;
    }

    const tok = getDriverToken();
    if (!tok) {
      clearDriverToken();
      router.replace("/driver/login");
      return;
    }

    const cached = getCachedDriverIdentity();
    if (cached) {
      setDriver(cached);
      setChecking(false);
    }

    let cancelled = false;
    apiFetch<{ driver: DriverSessionDTO }>("/api/driver/me")
      .then((res) => {
        if (!cancelled) {
          saveDriverToken(tok, res.driver);
          setDriver(res.driver);
          setChecking(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearDriverToken();
          router.replace("/driver/login");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialDriver, router]);

  if (checking || !driver) {
    return (
      <AppShell title="Driver Portal" subtitle="Opening driver dashboard…" back="/">
        <div className="flex justify-center py-20 text-slate-400">
          <Spinner />
        </div>
      </AppShell>
    );
  }

  return <DriverDashboard initialDriver={driver} onLogout={() => window.location.reload()} />;
}
