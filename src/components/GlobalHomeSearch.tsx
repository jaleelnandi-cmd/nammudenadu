"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type SearchListingItem = {
  id: number;
  name: string;
  malayalam?: string | null;
  phone: string;
  secondaryPhone?: string | null;
  townSlug?: string | null;
  category?: string | null;
  subCategory?: string | null;
  address?: string | null;
  isActive?: boolean;
};

const CACHE_KEY = "nammudenadu_home_search_cache_v1";

export function GlobalHomeSearch() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchListingItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {}

    async function loadListings() {
      setLoading(true);
      try {
        const res = await fetch("/api/directory?all=1");
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.listings)
          ? data.listings
          : Array.isArray(data)
            ? data
            : [];
        if (!cancelled && list.length > 0) {
          setItems(list);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(list));
          } catch {}
        }
      } catch {}
      finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadListings();
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(() => {
    const raw = query.trim();
    if (raw.length < 3) return [];
    const qLower = raw.toLowerCase();
    const qDigits = raw.replace(/\D/g, "");

    return items
      .filter((item) => {
        if (item.isActive === false) return false;
        const nameMatch =
          (item.name || "").toLowerCase().includes(qLower) ||
          (item.malayalam || "").toLowerCase().includes(qLower) ||
          (item.address || "").toLowerCase().includes(qLower);
        const phoneDigits = `${item.phone || ""} ${item.secondaryPhone || ""}`.replace(/\D/g, "");
        const phoneMatch = qDigits.length >= 3 && phoneDigits.includes(qDigits);
        return nameMatch || phoneMatch;
      })
      .slice(0, 15);
  }, [items, query]);

  const cleanTel = (num: string) => (num || "").replace(/[^0-9+]/g, "");

  return (
    <section className="mx-auto w-full max-w-3xl px-3 pt-3 pb-1">
      <div className="relative rounded-2xl border border-emerald-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="pl-2 text-lg" aria-hidden="true">🔍</span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shop name or phone number (3+ letters/digits)..."
            aria-label="Search shop name or phone number"
            className="w-full bg-transparent py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              âœ•
            </button>
          ) : null}
        </div>

        {query.trim().length > 0 && query.trim().length < 3 ? (
          <p className="px-2 pt-1.5 text-xs text-slate-500">
            Type at least 3 letters or digits to search...
          </p>
        ) : null}

        {query.trim().length >= 3 ? (
          <div className="mt-2.5 max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70">
            {results.length === 0 ? (
              <div className="p-3 text-center text-xs font-medium text-slate-500">
                {loading ? "Searching..." : `No matching shops or numbers found for "${query.trim()}".`}
              </div>
            ) : (
              results.map((item) => {
                const href = item.category
                  ? `/directory/${encodeURIComponent(item.category)}${item.townSlug ? `?town=${encodeURIComponent(item.townSlug)}` : ""}`
                  : "/";
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2.5 hover:bg-white transition-colors"
                  >
                    <Link href={href} className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {item.name}
                      </div>
                      {item.malayalam ? (
                        <div className="truncate text-xs text-slate-600">
                          {item.malayalam}
                        </div>
                      ) : null}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <span className="rounded bg-emerald-100/80 px-1.5 py-0.5 text-emerald-900 uppercase">
                          {item.category || "directory"}
                        </span>
                        {item.townSlug ? (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-700 capitalize">
                            {item.townSlug}
                          </span>
                        ) : null}
                        <span className="font-extrabold tracking-wide text-slate-900 tabular-nums">{item.phone}</span>
                      </div>
                    </Link>

                    {item.phone ? (
                      <a
                        href={`tel:${cleanTel(item.phone)}`}
                        className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-slate-900 shadow-sm hover:bg-emerald-700"
                      >
                        📞 Call
                      </a>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}


