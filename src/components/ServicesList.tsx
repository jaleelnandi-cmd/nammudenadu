"use client";

import { useMemo, useState } from "react";

import { CallButton, EmptyState, Input } from "@/components/ui";
import { SERVICE_TYPES, getServiceType } from "@/lib/directory";
import type { DirectoryListingDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

/**
 * Interactive Services directory ("à´¸àµ¼à´µàµ€à´¸àµà´•àµ¾"):
 *  - Common across ALL towns/villages
 *  - Supports filtering by Service Type sub-category:
 *      Workshop, AC Service, Fridge & Washing Machine, Dish/DTH, CCTV, Other
 *  - Search by provider name, service type, address, notes, or phone
 *  - Card-based UI matching Nattu Vandi style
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
          Filter by Service Type Â· à´¸àµ‡à´µà´¨ à´µà´¿à´­à´¾à´—à´‚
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
        placeholder="Search services (Workshop, AC, Fridge, Dish, CCTV, name, phone)â€¦"
      />

      {visible.length === 0 ? (
        <EmptyState
          emoji="ðŸ› ï¸"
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
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-800"
              >
                Show All Services
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visible.map((item, idx) => {
            const st = getServiceType(item.serviceType ?? "other");
            const alternating =
              idx % 2 === 0
                ? "border-slate-400 bg-white"
                : "border-blue-200/90 bg-[#EFF6FF]";
            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between rounded-2xl border p-4 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.14)] transition hover:-translate-y-0.5 hover:border-emerald-700 hover:bg-emerald-50 hover:shadow-lg ${alternating}`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                        st?.badgeClass ??
                        "bg-violet-100 text-violet-800 ring-violet-200"
                      }`}
                    >
                      <span aria-hidden="true">{st?.emoji ?? "ðŸ› ï¸"}</span>
                      <span>
                        {st ? `${st.name} Â· ${st.malayalam}` : "Local Service"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                      ðŸŒ All Towns
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-base font-extrabold text-slate-900">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{item.address}</p>
                  {item.notes ? (
                    <p className="mt-1.5 rounded-xl bg-slate-50/90 px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200/70">
                      â„¹ï¸ {item.notes}
                    </p>
                  ) : null}
                </div>

                <div className="mt-3.5 border-t border-slate-400/70 pt-3">
                  <p className="mb-2 font-mono text-sm font-bold text-slate-800">
                    ðŸ“ž {displayPhone(item.phone)}
                  </p>
                  <CallButton
                    mobile={item.phone}
                    label={`Call Â· ${displayPhone(item.phone)}`}
                    size="lg"
                    className="w-full"
                  />
                </div>
              </article>
            );
          })}
        </div>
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
          ? "bg-white text-slate-900 shadow-sm"
          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}
