"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { apiFetch, clearAdminToken } from "@/lib/client";

export type AdminTab = "overview" | "drivers" | "towns" | "listings" | "preview" | "settings";
const TABS: { tab: AdminTab; href: string; label: string; emoji: string }[] = [
  { tab: "overview", href: "/admin", label: "Overview", emoji: "📊" },
  { tab: "drivers", href: "/admin/drivers", label: "Drivers", emoji: "🧑‍✈️" },
  { tab: "towns", href: "/admin/towns", label: "Towns", emoji: "🏘️" },
  { tab: "listings", href: "/admin/listings", label: "Directory", emoji: "📒" },
  { tab: "preview", href: "/admin?preview=1", label: "Home Page Preview", emoji: "🏠" },  { tab: "settings", href: "/admin/settings", label: "Security", emoji: "⚙️" },
];

export function AdminNav({
  activeTab,
  onChange,
}: {
  activeTab: AdminTab;
  onChange: (tab: AdminTab) => void;
}) {
  return (
    <nav
      aria-label="Admin sections"
      className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-6"
    >
      {TABS.map((item) => (
        <a
          key={item.tab}
          href={item.href}
          aria-current={activeTab === item.tab ? "page" : undefined}
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (item.tab === "preview") { window.location.href = "/admin?preview=1"; return; } event.preventDefault(); onChange(item.tab);
          }}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === item.tab
              ? "bg-white text-slate-900 shadow"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span aria-hidden="true">{item.emoji}</span>
          {item.label}
        </a>
      ))}
    </nav>
  );
}

export function AdminLogoutButton({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function logout() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/api/admin/logout", { method: "POST" });
      clearAdminToken();
      onLoggedOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logout failed. Please retry.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        loading={loading}
        onClick={() => void logout()}
      >
        Logout
      </Button>
      {error ? (
        <p
          role="alert"
          className="absolute right-0 top-11 z-30 w-64 rounded-xl border border-rose-200 bg-white p-3 text-sm text-rose-700 shadow-lg"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
