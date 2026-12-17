"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoginForm, type AdminLoginResult } from "@/components/AdminLoginForm";
import { AdminLogoutButton, AdminNav, type AdminTab } from "@/components/AdminNav";
import { AdminSettings } from "@/components/AdminSettings";
import { ListingManager } from "@/components/ListingManager";
import { TownManager } from "@/components/TownManager";
import { Alert, AppShell, Spinner } from "@/components/ui";
import {
  apiFetch,
  ClientApiError,
  clearAdminToken,
  clearSavedAdminSignIn,
  getAdminToken,
  saveAdminToken,
  type CachedAdminIdentity,
} from "@/lib/client";

export function AdminWorkspace({ initialTab = "listings" }: { initialTab?: string }) {
  const defaultTab: AdminTab =
    initialTab === "towns"
      ? "towns"
      : initialTab === "settings"
        ? "settings"
        : "listings";

  const [admin, setAdmin] = useState<CachedAdminIdentity | null>(null);
  const [tab, setTab] = useState<AdminTab>(defaultTab);
  const [checking, setChecking] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ admin: CachedAdminIdentity }>("/api/admin/me");
      if (res?.admin && Number.isInteger(res.admin.id)) {
        setAdmin(res.admin);
      } else {
        setAdmin(null);
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        clearAdminToken();
        setAdmin(null);
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not verify admin session.");
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  function handleSignedIn(result: AdminLoginResult) {
    saveAdminToken(result.token, result.admin);
    setAdmin(result.admin);
    setTab(defaultTab);
    setErrorMsg(null);
  }

  function handleSessionExpired() {
    clearAdminToken();
    setAdmin(null);
    setErrorMsg("Session expired. Please sign in again.");
  }

  function handleSignedOut() {
    clearSavedAdminSignIn();
    setAdmin(null);
    setTab("listings");
  }

  async function handleResetSignIn(): Promise<boolean> {
    clearSavedAdminSignIn();
    setAdmin(null);
    setErrorMsg(null);
    return true;
  }

  function handleTabChange(next: AdminTab) {
    if (next === "preview") {
      window.location.href = "/";
      return;
    }
    setTab(next);
  }

  if (checking && !admin && !getAdminToken()) {
    return (
      <AppShell title="Admin Panel" subtitle="Checking session..." back="/">
        <div className="flex items-center justify-center py-12 text-sm text-slate-600">
          <Spinner className="mr-2 h-4 w-4" />
          Loading Admin Panel...
        </div>
      </AppShell>
    );
  }

  if (!admin) {
    return (
      <AppShell title="Admin Login" subtitle="Directory Management" back="/">
        {errorMsg ? (
          <div className="mb-4">
            <Alert kind="warning">{errorMsg}</Alert>
          </div>
        ) : null}
        <AdminLoginForm
          onAuthenticated={handleSignedIn}
          onInteraction={() => setErrorMsg(null)}
          onResetSignIn={handleResetSignIn}
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Admin Panel"
      subtitle={`Signed in as ${admin.username}`}
      back="/"
      right={<AdminLogoutButton onLoggedOut={handleSignedOut} />}
      wide
    >
      <AdminNav activeTab={tab} onChange={handleTabChange} />

      {tab === "towns" ? (
        <TownManager onSessionExpired={handleSessionExpired} />
      ) : tab === "settings" ? (
        <AdminSettings
          currentAdmin={admin}
          onCredentialsUpdated={(updated) => setAdmin(updated)}
          onSessionExpired={handleSessionExpired}
        />
      ) : (
        <ListingManager onSessionExpired={handleSessionExpired} />
      )}
    </AppShell>
  );
}
