"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminLoginForm, type AdminLoginResult } from "@/components/AdminLoginForm";
import { AdminLogoutButton, AdminNav, type AdminTab } from "@/components/AdminNav";
import { AdminOverview } from "@/components/AdminOverview";
import { DriverManager } from "@/components/DriverManager";
import { AdminSettings } from "@/components/AdminSettings";
import { ListingManager } from "@/components/ListingManager";
import { TownManager } from "@/components/TownManager";
import { Alert, AppShell, Button, Spinner } from "@/components/ui";
import {
  apiFetch,
  ClientApiError,
  clearAdminToken,
  clearSavedAdminSignIn,
  getAdminToken,
  saveAdminToken,
  type CachedAdminIdentity,
} from "@/lib/client";

type AdminIdentityWithRole = CachedAdminIdentity & {
  role?: string | null;
  isSubAdmin?: boolean | null;
};

function isDataEntrySubAdmin(admin: AdminIdentityWithRole | null): boolean {
  if (!admin) return false;
  if (admin.isSubAdmin === true) return true;
  const roleStr = String(admin.role ?? "").toLowerCase();
  if (
    roleStr === "sub_admin" ||
    roleStr === "subadmin" ||
    roleStr === "data_entry" ||
    roleStr === "operator" ||
    roleStr === "editor"
  ) {
    return true;
  }
  const uname = String(admin.username ?? "").trim().toLowerCase();
  return uname.startsWith("sub_") || uname.startsWith("sub-") || uname.startsWith("entry");
}

function pathForTab(tab: AdminTab, subAdminMode: boolean) {
  if (subAdminMode) return "/admin/listings";
  if (tab === "drivers") return "/admin/drivers";
  if (tab === "towns") return "/admin/towns";
  if (tab === "listings") return "/admin/listings";
  if (tab === "settings") return "/admin/settings";
  return "/admin";
}

function tabFromPath(pathname: string, subAdminMode: boolean): AdminTab {
  if (subAdminMode) return "listings";
  if (pathname.endsWith("/drivers")) return "drivers";
  if (pathname.endsWith("/towns")) return "towns";
  if (pathname.endsWith("/listings")) return "listings";
  if (pathname.endsWith("/settings")) return "settings";
  return "overview";
}

function updateAddress(path: string, replace = true) {
  try {
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState(null, "", path);
      else window.history.pushState(null, "", path);
    }
  } catch { /* Rendering the panel never depends on browser history permissions. */ }
}

type Notice = { text: string; kind: "warning" | "info"; retry: boolean };

export function AdminWorkspace({ initialTab = "overview" }: { initialTab?: AdminTab }) {
  const [admin, setAdmin] = useState<AdminIdentityWithRole | null>(null);
  const [pendingOverviewCount, setPendingOverviewCount] = useState<number>(0);
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [checking, setChecking] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const checkRequest = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const tabRef = useRef(initialTab);

  const subAdminMode = isDataEntrySubAdmin(admin);

  const cancelCheck = useCallback(() => {
    generation.current++;
    checkRequest.current?.abort();
    setChecking(false);
    setNotice(null);
  }, []);

  const restore = useCallback(() => {
    checkRequest.current?.abort();
    const controller = new AbortController();
    checkRequest.current = controller;
    const attempt = ++generation.current;
    const tokenAtStart = getAdminToken();
    setChecking(true);
    setNotice(null);
    void apiFetch<{ admin: AdminIdentityWithRole }>("/api/admin/me", { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted || generation.current !== attempt) return;
        if (!res.admin || !Number.isInteger(res.admin.id) || typeof res.admin.username !== "string") {
          throw new Error("Unable to verify your saved session. Please sign in below.");
        }
        const isSub = isDataEntrySubAdmin(res.admin);
        const nextTab = isSub ? "listings" : tabRef.current;
        tabRef.current = nextTab;
        setTab(nextTab);
        setAdmin(res.admin);
        updateAddress(pathForTab(nextTab, isSub));
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || generation.current !== attempt) return;
        if (err instanceof ClientApiError && err.status === 401) {
          if (tokenAtStart && getAdminToken() === tokenAtStart) {
            clearAdminToken(tokenAtStart);
            void apiFetch<{ admin: AdminIdentityWithRole }>("/api/admin/me", {
              signal: controller.signal,
            })
              .then((res) => {
                if (controller.signal.aborted || generation.current !== attempt) return;
                if (res.admin && Number.isInteger(res.admin.id)) {
                  const isSub = isDataEntrySubAdmin(res.admin);
                  const nextTab = isSub ? "listings" : tabRef.current;
                  tabRef.current = nextTab;
                  setTab(nextTab);
                  setAdmin(res.admin);
                  updateAddress(pathForTab(nextTab, isSub));
                  return;
                }
                setAdmin(null);
              })
              .catch(() => {
                if (!controller.signal.aborted && generation.current === attempt) {
                  setAdmin(null);
                  setNotice(null);
                }
              });
            return;
          }
          setAdmin(null);
          setNotice(null);
        } else {
          setNotice({ text: err instanceof Error ? err.message : "Could not check your session. Please retry.", kind: "warning", retry: true });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && generation.current === attempt) setChecking(false);
      });
  }, []);

  useEffect(() => {
    if (!admin) return;
    let cancelled = false;
    apiFetch<{ listings?: Array<{ isActive?: boolean; notes?: string | null }> }>("/api/admin/listings")
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.listings) ? data.listings : [];
        const cnt = list.filter((x) => !x.isActive).length;
        void cnt;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [admin, tab]);

  useEffect(() => {
    restore();
    const backOrForward = () => {
      const next = tabFromPath(window.location.pathname, subAdminMode);
      tabRef.current = next;
      setTab(next);
    };
    window.addEventListener("popstate", backOrForward);
    return () => {
      generation.current++;
      checkRequest.current?.abort();
      window.removeEventListener("popstate", backOrForward);
    };
  }, [restore, subAdminMode]);

  function signedIn(result: AdminLoginResult) {
    cancelCheck();
    saveAdminToken(result.token, result.admin);
    const loggedInAdmin = result.admin as AdminIdentityWithRole;
    const isSub = isDataEntrySubAdmin(loggedInAdmin);
    const nextTab = isSub ? "listings" : tabRef.current;
    tabRef.current = nextTab;
    setTab(nextTab);
    setAdmin(loggedInAdmin);
    updateAddress(pathForTab(nextTab, isSub));
  }

  const expired = useCallback((err?: ClientApiError) => {
    cancelCheck();
    setAdmin(null);
    if (err?.code === "ADMIN_SESSION_MISSING" && getAdminToken()) {
      setNotice({ text: "Your session could not be verified. Please retry or reset the saved sign-in.", kind: "warning", retry: true });
      return;
    }
    clearAdminToken();
    setNotice({ text: "This sign-in has ended. Enter your username and password to continue.", kind: "info", retry: false });
  }, [cancelCheck]);

  function signedOut() {
    cancelCheck();
    clearSavedAdminSignIn();
    setAdmin(null);
    setTab("overview");
    tabRef.current = "overview";
    updateAddress("/admin/login");
  }

  async function resetSavedSignIn(): Promise<boolean> {
    if (resetting) return false;
    cancelCheck();
    setResetting(true);
    try {
      await apiFetch("/api/admin/logout", { method: "POST" });
      clearSavedAdminSignIn();
      setAdmin(null);
      setFormVersion((version) => version + 1);
      setNotice({ text: "Old sign-in data cleared. Enter your username and password below.", kind: "info", retry: false });
      return true;
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "Unable to clear sign-in data. Please retry.", kind: "warning", retry: false });
      return false;
    } finally { setResetting(false); }
  }

  if (!admin) {
    return (
      <AppShell title="Admin Panel" subtitle="Restricted access" back="/">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-900 text-4xl shadow-lg" aria-hidden="true">🛡️</span>
          <h2 className="mt-4 text-xl font-extrabold text-slate-900">Administrator Login</h2>
          <p className="mt-1 text-sm text-slate-500">Manage towns, directory establishments, and driver accounts.</p>
        </div>
        {checking ? <p role="status" className="mb-3 flex items-center justify-center gap-2 text-xs text-slate-500"><Spinner className="h-3 w-3" />Checking saved session…</p> : null}
        {notice ? (
          <div className="mb-4 space-y-2">
            <Alert kind={notice.kind}>{notice.text}</Alert>
            {notice.retry ? <Button size="sm" variant="outline" onClick={restore} loading={checking}>Retry opening Admin Panel</Button> : null}
          </div>
        ) : null}
        <AdminLoginForm key={formVersion} onAuthenticated={signedIn} onInteraction={cancelCheck} onResetSignIn={resetSavedSignIn} />
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
          <a href="/admin/recover" className="font-semibold text-emerald-700 hover:underline">Forgot admin ID or password?</a>
          <button type="button" onClick={() => void resetSavedSignIn()} disabled={resetting}
            className="font-semibold text-slate-500 underline disabled:opacity-60">
            {resetting ? "Clearing saved sign-in…" : "Reset saved sign-in"}
          </button>
        </div>
        <p className="mt-4 text-center text-[10px] text-slate-400">Admin access · v5</p>
      </AppShell>
    );
  }

  if (subAdminMode) {
    return (
      <AppShell
        title="Data Entry Panel"
        subtitle={`Sub-Admin · ${admin.username}`}
        back="/"
        right={<AdminLogoutButton onLoggedOut={signedOut} />}
        wide
      >
        <div className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          ✏️ Data Entry Mode: You can add new listings, phone numbers, addresses, photos, and map links. Deleting, hiding, ordering, popups, and settings are restricted to Main Admin.
        </div>
        <ListingManager onSessionExpired={expired} subAdminOnly />
      </AppShell>
    );
  }

  return (
    <AppShell title="Admin Panel" subtitle={`Signed in as ${admin.username}`} back="/" right={<AdminLogoutButton onLoggedOut={signedOut} />} wide>
      <AdminNav activeTab={tab} onChange={(next) => {
        setTab(next);
        tabRef.current = next;
        updateAddress(pathForTab(next, false), false);
      }} />
      {tab === "drivers" ? (
        <DriverManager onSessionExpired={expired} />
      ) : tab === "towns" ? (
        <TownManager onSessionExpired={expired} />
      ) : tab === "listings" ? (
        <ListingManager onSessionExpired={expired} />
      ) : tab === "settings" ? (
        <AdminSettings
          currentAdmin={admin}
          onCredentialsUpdated={(updated) => setAdmin(updated)}
          onSessionExpired={expired}
        />
      ) : (
        <AdminOverview onSessionExpired={expired} />
      )}
      <p className="mt-6 text-center text-xs text-slate-400"><a href="/admin/basic" className="hover:underline">Basic admin view</a> · Admin access v5</p>
    </AppShell>
  );
}