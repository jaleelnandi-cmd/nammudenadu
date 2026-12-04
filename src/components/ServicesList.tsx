"use client";

import { useMemo, useState } from "react";

import { CallButton, EmptyState, Input } from "@/components/ui";
import { SERVICE_TYPES, getServiceType } from "@/lib/directory";
import type { DirectoryListingDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

/**
 * Interactive Services directory ("സർവീസുകൾ"):
 *  - Common across ALL towns/villages
 *  - Supports filtering by Service Type sub-category:
 *      Workshop, AC Service, Fridge & Washing Machine, Dish/DTH, CCTV, Other
 *  - Search by provider name, service type, address, notes, or phone
 *  - Direct clickable phone number (`tel:` link)
 */
export function ServicesList({
  listings,
}: {
  listings: DirectoryListingDTO[];
}) {
  const [selectedType, setSelectedType] = useState<string>("all");
  const [search, setSearch] = useState("");

  const countsByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of listings) {
      const key = item.serviceType || "other";
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [listings]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((item) => {
      const typeKey = item.serviceType || "other";
      if (selectedType !== "all" && typeKey !== selectedType) return false;
      if (!q) return true;
      const meta = getServiceType(typeKey);
      return (
        item.name.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        (item.notes?.toLowerCase().includes(q) ?? false) ||
        (meta?.name.toLowerCase().includes(q) ?? false) ||
        (meta?.malayalam.toLowerCase().includes(q) ?? false)
      );
    });
  }, [listings, selectedType, search]);

  return (
    <div className="space-y-4">
      {/* Service Type Filter Chips */}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Filter by Service Type · സേവന വിഭാഗം
        </p>
        <div className="flex flex-wrap gap-2">
          <FilterChip
            active={selectedType === "all"}
            onClick={() => setSelectedType("all")}
          >
            All ({listings.length})
          </FilterChip>
          {SERVICE_TYPES.map((st) => {
            const cnt = countsByType.get(st.slug) ?? 0;
            return (
              <FilterChip
                key={st.slug}
                active={selectedType === st.slug}
                onClick={() => setSelectedType(st.slug)}
              >
                {st.emoji} {st.malayalam} ({cnt})
              </FilterChip>
            );
          })}
        </div>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search services (Workshop, AC, Fridge, Dish, CCTV, name, phone)…"
      />

      {visible.length === 0 ? (
        <EmptyState
          emoji="🛠️"
          title="No matching service providers found"
          text="Try choosing 'All' above or clearing your search. Admins can add new service numbers anytime."
          action={
            selectedType !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedType("all");
                  setSearch("");
                }}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Show All Services
              </button>
            ) : null
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((item, idx) => {
            const st = getServiceType(item.serviceType ?? "other");
            const alternating =
              idx % 2 === 0
                ? "border-slate-200 bg-white"
                : "border-blue-200 bg-[#EFF6FF]";
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-4 shadow-sm ${alternating}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                      st?.badgeClass ??
                      "bg-violet-100 text-violet-800 ring-violet-200"
                    }`}
                  >
                    <span aria-hidden="true">{st?.emoji ?? "🛠️"}</span>
                    <span>
                      {st ? `${st.name} · ${st.malayalam}` : "Local Service"}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                    🌐 All Towns (Common)
                  </span>
                </div>

                <h3 className="mt-2 text-base font-extrabold text-slate-900">
                  {item.name}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{item.address}</p>
                {item.notes ? (
                  <p className="mt-1 text-xs text-slate-500">ℹ️ {item.notes}</p>
                ) : null}
                <p className="mt-2 font-mono text-sm font-bold text-slate-800">
                  📞 {displayPhone(item.phone)}
                </p>

                <div className="mt-3">
                  <CallButton
                    mobile={item.phone}
                    label={`Call · ${displayPhone(item.phone)}`}
                    size="lg"
                    className="w-full"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "bg-slate-900 text-white shadow-sm"
          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}
