"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { DIRECTORY_CATEGORIES } from "@/lib/directory";
import { displayPhone } from "@/lib/utils";

type SectionItem = {
  slug: string;
  name: string;
  malayalam: string;
  emoji: string;
  parentSlug?: string | null;
};

type ListingRow = {
  id: number;
  name: string;
  nameMl?: string | null;
  phone: string;
  category: string;
  subCategory?: string | null;
  sortOrder?: number | null;
  isActive?: boolean;
};

const ORDER_KEY = "nammude_nadu_section_order_v1";
const HIDDEN_KEY = "a2kerala_hidden_sections_v1";
const CUSTOM_KEY = "a2kerala_custom_sections_v1";
const OVERRIDES_KEY = "a2kerala_section_overrides_v1";
const SUB_ORDER_KEY = "nammude_nadu_sub_order_v1";
const LISTING_SORT_MODE_KEY = "nammude_nadu_listing_sort_mode_v1";

type SortMode = "manual" | "alpha_en" | "alpha_ml";

export function AdminOrderingSettings() {
  const [sortMode, setSortMode] = useState<SortMode>("manual");
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<string[]>([]);
  const [customSections, setCustomSections] = useState<SectionItem[]>([]);
  const [overrides, setOverrides] = useState<Record<string, { name?: string; malayalam?: string; emoji?: string }>>({});
  const [subOrders, setSubOrders] = useState<Record<string, string[]>>({});

  const [selectedParentSlug, setSelectedParentSlug] = useState<string>("shop");
  const [listingCatFilter, setListingCatFilter] = useState<string>("all");
  const [listings, setListings] = useState<ListingRow[]>([]);
  const [loadingListings, setLoadingListings] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem(LISTING_SORT_MODE_KEY);
      if (savedMode === "manual" || savedMode === "alpha_en" || savedMode === "alpha_ml") {
        setSortMode(savedMode);
      }
      const ord = JSON.parse(window.localStorage.getItem(ORDER_KEY) || "[]");
      if (Array.isArray(ord)) setSectionOrder(ord);
      const hid = JSON.parse(window.localStorage.getItem(HIDDEN_KEY) || "[]");
      if (Array.isArray(hid)) setHiddenSlugs(hid);
      const cus = JSON.parse(window.localStorage.getItem(CUSTOM_KEY) || "[]");
      if (Array.isArray(cus)) setCustomSections(cus);
      const ov = JSON.parse(window.localStorage.getItem(OVERRIDES_KEY) || "{}");
      if (ov && typeof ov === "object") setOverrides(ov);
      const subOrd = JSON.parse(window.localStorage.getItem(SUB_ORDER_KEY) || "{}");
      if (subOrd && typeof subOrd === "object") setSubOrders(subOrd);
    } catch {}
  }, []);

  async function fetchListings() {
    setLoadingListings(true);
    try {
      const res = await apiFetch<{ listings?: ListingRow[] }>("/api/admin/listings");
      setListings(Array.isArray(res?.listings) ? res.listings : []);
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoadingListings(false);
    }
  }

  useEffect(() => {
    void fetchListings();
  }, []);

  const orderedSections = useMemo<SectionItem[]>(() => {
    const base: SectionItem[] = DIRECTORY_CATEGORIES.map((c) => ({
      slug: c.slug,
      name: c.name,
      malayalam: c.malayalam,
      emoji: c.emoji,
    }));
    const customMain = customSections.filter((s) => !s.parentSlug);
    const combined = [...base, ...customMain]
      .filter((item, idx, arr) => arr.findIndex((x) => x.slug === item.slug) === idx && !hiddenSlugs.includes(item.slug))
      .map((item) => {
        const ov = overrides[item.slug];
        return ov
          ? {
              ...item,
              name: ov.name || item.name,
              malayalam: ov.malayalam || item.malayalam,
              emoji: ov.emoji || item.emoji,
            }
          : item;
      });

    if (!sectionOrder.length) return combined;
    const rank = new Map(sectionOrder.map((slug, idx) => [slug, idx]));
    return [...combined].sort((a, b) => {
      const ra = rank.has(a.slug) ? rank.get(a.slug)! : 9999;
      const rb = rank.has(b.slug) ? rank.get(b.slug)! : 9999;
      return ra - rb;
    });
  }, [customSections, hiddenSlugs, overrides, sectionOrder]);

  const orderedSubSections = useMemo<SectionItem[]>(() => {
    const cat = DIRECTORY_CATEGORIES.find((c) => c.slug === selectedParentSlug);
    const builtInSubs: SectionItem[] = (cat?.subCategories || []).map((sub) => ({
      slug: sub.slug,
      name: sub.name,
      malayalam: sub.malayalam,
      emoji: sub.emoji,
      parentSlug: selectedParentSlug,
    }));
    const customSubs = customSections.filter((s) => s.parentSlug === selectedParentSlug);
    const merged = [...builtInSubs, ...customSubs].filter(
      (item, idx, arr) => arr.findIndex((x) => x.slug === item.slug) === idx && !hiddenSlugs.includes(item.slug),
    );
    const orderArr = subOrders[selectedParentSlug] || [];
    if (!orderArr.length) return merged;
    const rank = new Map(orderArr.map((slug, idx) => [slug, idx]));
    return [...merged].sort((a, b) => {
      const ra = rank.has(a.slug) ? rank.get(a.slug)! : 9999;
      const rb = rank.has(b.slug) ? rank.get(b.slug)! : 9999;
      return ra - rb;
    });
  }, [selectedParentSlug, customSections, hiddenSlugs, subOrders]);

  const filteredListings = useMemo(() => {
    const list =
      listingCatFilter === "all"
        ? listings
        : listings.filter((l) => l.category === listingCatFilter);

    return [...list].sort((a, b) => {
      const ao = a.sortOrder ?? 9999;
      const bo = b.sortOrder ?? 9999;
      if (ao !== bo) return ao - bo;
      if (sortMode === "alpha_en") {
        return (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" });
      }
      if (sortMode === "alpha_ml") {
        return (a.nameMl || a.name || "").localeCompare(b.nameMl || b.name || "", "ml", { sensitivity: "base" });
      }
      return a.id - b.id;
    });
  }, [listings, listingCatFilter, sortMode]);

  function saveSortMode(nextMode: SortMode) {
    setSortMode(nextMode);
    try {
      window.localStorage.setItem(LISTING_SORT_MODE_KEY, nextMode);
    } catch {}
    setNotice(
      nextMode === "manual"
        ? "Sorting set to Custom Position Order."
        : nextMode === "alpha_en"
          ? "Sorting set to Alphabetical (A–Z)."
          : "Sorting set to Malayalam (അ–ഹ).",
    );
  }

  function moveSectionToIndex(fromIdx: number, toIdx: number) {
    const slugs = orderedSections.map((s) => s.slug);
    if (fromIdx < 0 || fromIdx >= slugs.length) return;
    const clampedTo = Math.max(0, Math.min(slugs.length - 1, toIdx));
    if (fromIdx === clampedTo) return;
    const [moved] = slugs.splice(fromIdx, 1);
    slugs.splice(clampedTo, 0, moved);
    setSectionOrder(slugs);
    try {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(slugs));
    } catch {}
    setNotice("Updated Section order.");
  }

  function moveSubSectionToIndex(fromIdx: number, toIdx: number) {
    const slugs = orderedSubSections.map((s) => s.slug);
    if (fromIdx < 0 || fromIdx >= slugs.length) return;
    const clampedTo = Math.max(0, Math.min(slugs.length - 1, toIdx));
    if (fromIdx === clampedTo) return;
    const [moved] = slugs.splice(fromIdx, 1);
    slugs.splice(clampedTo, 0, moved);
    const nextSubOrders = { ...subOrders, [selectedParentSlug]: slugs };
    setSubOrders(nextSubOrders);
    try {
      window.localStorage.setItem(SUB_ORDER_KEY, JSON.stringify(nextSubOrders));
    } catch {}
    setNotice("Updated Sub-Section order.");
  }

  async function updateListingSortOrder(item: ListingRow, nextOrder: number) {
    const clamped = Math.max(1, Math.min(9999, Math.round(nextOrder)));
    setSavingId(item.id);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, {
        method: "PATCH",
        json: { sortOrder: clamped },
      });
      setListings((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, sortOrder: clamped } : row)),
      );
      setNotice(`Updated "${item.name}" position to #${clamped}.`);
    } catch {
      setNotice(`Could not update position for "${item.name}".`);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">
          Ordering, Position &amp; Sorting Settings
        </h2>
        <p className="text-xs text-slate-500">
          Control the position of Sections, Sub-Sections, and which Mobile Numbers appear first.
        </p>
      </div>

      {notice ? <Alert kind="success">{notice}</Alert> : null}

      {/* 1. Listing Sort Mode */}
      <Card>
        <h3 className="text-sm font-extrabold text-slate-900">
          1. Mobile Numbers / Listings Sorting Mode
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Choose how numbers are sorted after pinned/top priority items.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => saveSortMode("manual")}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
              sortMode === "manual"
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div>Custom Position Order</div>
            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
              By Position #1, #2, #3...
            </div>
          </button>
          <button
            type="button"
            onClick={() => saveSortMode("alpha_en")}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
              sortMode === "alpha_en"
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div>Alphabetical (A–Z)</div>
            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
              English name A to Z
            </div>
          </button>
          <button
            type="button"
            onClick={() => saveSortMode("alpha_ml")}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
              sortMode === "alpha_ml"
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div>Malayalam (അ–ഹ)</div>
            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
              മലയാളം അക്ഷരമാല ക്രമം
            </div>
          </button>
        </div>
      </Card>

      {/* 2. Sections Order */}
      <Card>
        <h3 className="text-sm font-extrabold text-slate-900">
          2. Sections Order &amp; Position
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Move sections up/down or enter a position number (#1 appears first).
        </p>
        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {orderedSections.map((sec, idx) => (
            <div
              key={sec.slug}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-slate-900">
                  <span className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    #{idx + 1}
                  </span>
                  {sec.emoji} {sec.malayalam || sec.name}
                </div>
                <div className="truncate text-[11px] text-slate-500">{sec.name}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={orderedSections.length}
                  defaultValue={idx + 1}
                  key={`${sec.slug}-${idx}`}
                  onBlur={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val >= 1) moveSectionToIndex(idx, val - 1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const val = Number((e.target as HTMLInputElement).value);
                      if (Number.isFinite(val) && val >= 1) moveSectionToIndex(idx, val - 1);
                    }
                  }}
                  aria-label={`Position for ${sec.name}`}
                  className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-800"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={idx === 0}
                  onClick={() => moveSectionToIndex(idx, idx - 1)}
                  className="px-2 py-1 text-xs"
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={idx === orderedSections.length - 1}
                  onClick={() => moveSectionToIndex(idx, idx + 1)}
                  className="px-2 py-1 text-xs"
                >
                  ↓
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* 3. Sub-Sections Order */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              3. Sub-Sections Order &amp; Position
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a Section to reorder its Sub-Sections.
            </p>
          </div>
          <select
            value={selectedParentSlug}
            onChange={(e) => setSelectedParentSlug(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
          >
            {orderedSections.map((sec) => (
              <option key={sec.slug} value={sec.slug}>
                {sec.emoji} {sec.name} ({sec.malayalam})
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {orderedSubSections.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              No sub-sections found in this section.
            </p>
          ) : (
            orderedSubSections.map((sub, idx) => (
              <div
                key={sub.slug}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-slate-900">
                    <span className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                      #{idx + 1}
                    </span>
                    {sub.emoji} {sub.malayalam || sub.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{sub.name}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={orderedSubSections.length}
                    defaultValue={idx + 1}
                    key={`${sub.slug}-${idx}`}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 1) moveSubSectionToIndex(idx, val - 1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const val = Number((e.target as HTMLInputElement).value);
                        if (Number.isFinite(val) && val >= 1) moveSubSectionToIndex(idx, val - 1);
                      }
                    }}
                    aria-label={`Position for ${sub.name}`}
                    className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-800"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={idx === 0}
                    onClick={() => moveSubSectionToIndex(idx, idx - 1)}
                    className="px-2 py-1 text-xs"
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={idx === orderedSubSections.length - 1}
                    onClick={() => moveSubSectionToIndex(idx, idx + 1)}
                    className="px-2 py-1 text-xs"
                  >
                    ↓
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* 4. Mobile Numbers / Listings Priority & Position */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              4. Mobile Numbers Order (Which Numbers Appear First)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Lower position numbers (#1, #2, #3) appear at the top. Click &ldquo;Top #1&rdquo; to pin first.
            </p>
          </div>
          <select
            value={listingCatFilter}
            onChange={(e) => setListingCatFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
          >
            <option value="all">All Sections ({listings.length})</option>
            {orderedSections.map((sec) => (
              <option key={sec.slug} value={sec.slug}>
                {sec.emoji} {sec.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {loadingListings ? (
            <p className="p-3 text-xs text-slate-500">Loading mobile numbers…</p>
          ) : filteredListings.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              No mobile numbers found for this filter.
            </p>
          ) : (
            filteredListings.map((item, idx) => {
              const currentPos = item.sortOrder ?? idx + 1;
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-extrabold text-slate-900">
                      <span className="mr-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        Pos #{currentPos}
                      </span>
                      {item.nameMl || item.name}
                    </div>
                    <div className="truncate font-mono text-[11px] font-semibold text-slate-600">
                      {displayPhone(item.phone)} · {item.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingId === item.id || currentPos === 1}
                      onClick={() => void updateListingSortOrder(item, 1)}
                      className="px-2 py-1 text-[11px] font-bold text-emerald-700"
                    >
                      Top #1
                    </Button>
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      defaultValue={currentPos}
                      key={`${item.id}-${currentPos}`}
                      disabled={savingId === item.id}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 1 && val !== currentPos) {
                          void updateListingSortOrder(item, val);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const val = Number((e.target as HTMLInputElement).value);
                          if (Number.isFinite(val) && val >= 1 && val !== currentPos) {
                            void updateListingSortOrder(item, val);
                          }
                        }
                      }}
                      aria-label={`Position for ${item.name}`}
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-800"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingId === item.id || currentPos <= 1}
                      onClick={() => void updateListingSortOrder(item, Math.max(1, currentPos - 1))}
                      className="px-2 py-1 text-xs"
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingId === item.id}
                      onClick={() => void updateListingSortOrder(item, currentPos + 1)}
                      className="px-2 py-1 text-xs"
                    >
                      ↓
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>
    </div>
  );
}