"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Modal } from "@/components/Modal";
import { Input } from "@/components/ui";
import {
  getMostFrequentTownSlug,
  getSavedTownSlug,
  getTownFrequencies,
  recordTownVisit,
  saveSelectedTownSlug,
} from "@/lib/client";
import type { TownDTO } from "@/lib/types";

/**
 * Scrollable Town / Village selector modal + inline bar.
 *  - Clean popup window ("പ്രദേശം തിരഞ്ഞെടുക്കുക / Select Town / Village")
 *  - Tracks which town/village the user selects/visits most frequently and
 *    prioritizes it automatically at the top of the popup list & as default
 *  - Auto-closes smoothly once a town/village is selected
 */
export function TownBar({
  towns,
  selectedTown,
  hasExplicitSelection = true,
  promptOnFirstVisit = false,
  compact = false,
}: {
  towns: TownDTO[];
  selectedTown: TownDTO | null;
  hasExplicitSelection?: boolean;
  promptOnFirstVisit?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [frequencies, setFrequencies] = useState<Record<string, number>>({});
  const recordedSlugRef = useRef<string | null>(null);

  // Read device frequencies on mount & sync preferred / most-frequent default town
  useEffect(() => {
    setFrequencies(getTownFrequencies());

    if (hasExplicitSelection) {
      const slug = selectedTown ? selectedTown.slug : "all";
      saveSelectedTownSlug(slug);
      if (selectedTown && recordedSlugRef.current !== selectedTown.slug) {
        recordedSlugRef.current = selectedTown.slug;
        recordTownVisit(selectedTown.slug);
        setFrequencies(getTownFrequencies());
      }
      return;
    }

    const validSlugs = towns.map((t) => t.slug);
    const saved = getSavedTownSlug();
    const preferred =
      (saved && (saved === "all" || validSlugs.includes(saved)) ? saved : null) ??
      getMostFrequentTownSlug(validSlugs);

    if (preferred) {
      saveSelectedTownSlug(preferred);
      if (preferred !== "all") {
        router.refresh();
        return;
      }
    }

    if (promptOnFirstVisit && towns.length > 0) {
      setOpen(true);
    }
  }, [hasExplicitSelection, promptOnFirstVisit, router, selectedTown, towns]);

  const topFrequentSlug = useMemo(() => {
    let best: string | null = null;
    let bestCount = 0;
    for (const t of towns) {
      const cnt = frequencies[t.slug] ?? 0;
      if (cnt > bestCount) {
        bestCount = cnt;
        best = t.slug;
      }
    }
    return bestCount > 0 ? best : null;
  }, [towns, frequencies]);

  // Sort towns by visit frequency descending (most visited at the top), then alphabetically
  const orderedTowns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? towns.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.nameMl.toLowerCase().includes(q),
        )
      : [...towns];

    return filtered.sort((a, b) => {
      const fa = frequencies[a.slug] ?? 0;
      const fb = frequencies[b.slug] ?? 0;
      if (fb !== fa) return fb - fa;
      return a.name.localeCompare(b.name);
    });
  }, [towns, search, frequencies]);

  function selectTown(slug: string) {
    setSaving(true);
    if (slug !== "all") {
      recordTownVisit(slug);
      setFrequencies(getTownFrequencies());
    }
    saveSelectedTownSlug(slug);
    setOpen(false);
    setSearch("");

    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("town")) {
        url.searchParams.set("town", slug);
        router.replace(`${url.pathname}${url.search}`);
      } else {
        router.refresh();
      }
    } catch {
      router.refresh();
    }
    window.setTimeout(() => setSaving(false), 350);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFrequencies(getTownFrequencies());
          setOpen(true);
        }}
        className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-left shadow-sm transition hover:bg-emerald-100/75 active:scale-[0.99] ${
          compact ? "px-3 py-2" : "border-2 px-4 py-3"
        }`}
        aria-label="Select town or village"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm ${
              compact ? "h-8 w-8 text-sm" : "h-10 w-10 text-lg"
            }`}
            aria-hidden="true"
          >
            📍
          </span>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Town / പ്രദേശം
            </span>
            <span
              className={`block truncate font-extrabold text-slate-900 ${
                compact ? "text-sm" : "text-base"
              }`}
            >
              {selectedTown
                ? `${selectedTown.name} · ${selectedTown.nameMl}`
                : "All Towns · എല്ലാ പ്രദേശങ്ങളും"}
            </span>
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
          {saving ? "…" : "Change"}
        </span>
      </button>

      <Modal
        open={open}
        title="പ്രദേശം തിരഞ്ഞെടുക്കുക · Select Town"
        onClose={() => {
          if (!hasExplicitSelection && !getSavedTownSlug()) {
            const freqDefault = getMostFrequentTownSlug(towns.map((t) => t.slug));
            saveSelectedTownSlug(freqDefault ?? "all");
          }
          setOpen(false);
        }}
      >
        <p className="mb-3 text-xs leading-relaxed text-slate-600">
          Choose your town or village to view local government offices, schools,
          hospitals, shops, hotels, and Nattu Vandi vehicles in your area.
        </p>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search town (e.g. Moodadi, Thikkodi, Payyoli, Nandi)…"
          autoComplete="off"
        />

        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
          {orderedTowns.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No matching town found.
            </p>
          ) : (
            orderedTowns.map((town, idx) => {
              const active = selectedTown?.id === town.id;
              const isMostVisited = topFrequentSlug === town.slug;
              return (
                <button
                  key={town.id}
                  type="button"
                  onClick={() => selectTown(town.slug)}
                  className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                    active
                      ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200"
                      : idx % 2 === 0
                        ? "border-slate-200 bg-white hover:bg-slate-50"
                        : "border-blue-200 bg-[#EFF6FF] hover:bg-blue-100/70"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-bold text-slate-900">
                        {town.name}
                      </span>
                      {isMostVisited ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                          ★ Most visited
                        </span>
                      ) : null}
                    </div>
                    <span className="block text-xs font-medium text-emerald-800">
                      {town.nameMl}
                    </span>
                  </div>
                  {active ? (
                    <span className="shrink-0 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
                      Selected
                    </span>
                  ) : (
                    <span className="shrink-0 text-slate-400">›</span>
                  )}
                </button>
              );
            })
          )}

          {/* All Towns option */}
          <button
            type="button"
            onClick={() => selectTown("all")}
            className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
              !selectedTown
                ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200"
                : "border-slate-200 bg-slate-50/70 hover:bg-slate-100"
            }`}
          >
            <div>
              <span className="block text-sm font-bold text-slate-900">
                All Towns &amp; Villages
              </span>
              <span className="block text-xs text-slate-500">
                എല്ലാ പ്രദേശങ്ങളും കാണിക്കുക
              </span>
            </div>
            {!selectedTown ? (
              <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
                Selected
              </span>
            ) : (
              <span className="text-slate-400">›</span>
            )}
          </button>
        </div>
      </Modal>
    </>
  );
}
