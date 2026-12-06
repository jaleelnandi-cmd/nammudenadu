"use client";

import { useEffect, useMemo, useState } from "react";

import { Modal } from "@/components/Modal";
import { Button, CallButton, EmptyState, Input } from "@/components/ui";
import {
  getDirectoryCategory,
  type DirectorySectionMeta,
  type SubCategoryMeta,
} from "@/lib/directory";
import type { DirectoryListingDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

type ListingWithMedia = DirectoryListingDTO & {
  sortOrder?: number | null;
  displayOrder?: number | null;
  position?: number | null;
  photoUrl?: string | null;
  mapUrl?: string | null;
  subCategory?: string | null;
};

export type PromoPopupConfig = {
  enabled: boolean;
  title: string;
  message: string;
  photoUrl: string;
  seconds: number;
  updatedAt: string;
};

const POPUP_STORAGE_KEY = "nattuvandi_promo_popup_v1";

function parsePopupFromNotes(notes?: string | null): PromoPopupConfig | null {
  if (!notes) return null;
  const match = notes.match(/\[POPUP:([\s\S]*?)\]/i);
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1]) as Partial<PromoPopupConfig>;
    if (!parsed.title && !parsed.message && !parsed.photoUrl) return null;
    const secs =
      typeof parsed.seconds === "number" && Number.isFinite(parsed.seconds)
        ? Math.min(Math.max(Math.round(parsed.seconds), 1), 30)
        : 5;
    return {
      enabled: Boolean(parsed.enabled),
      title: String(parsed.title ?? ""),
      message: String(parsed.message ?? ""),
      photoUrl: String(parsed.photoUrl ?? ""),
      seconds: secs,
      updatedAt: String(parsed.updatedAt ?? ""),
    };
  } catch {
    return null;
  }
}

function getWhatsAppHref(phone: string, text?: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const base = `https://wa.me/${normalized}`;
  if (text && text.trim()) {
    return `${base}?text=${encodeURIComponent(text.trim())}`;
  }
  return base;
}

function resolveItemSubCategory(item: ListingWithMedia): string {
  if (item.subCategory && item.subCategory.trim()) {
    return item.subCategory.trim();
  }
  const subMatch = (item.notes ?? "").match(/\[SUB:([^\]]+)\]/i);
  if (subMatch?.[1] && subMatch[1].trim()) {
    return subMatch[1].trim();
  }
  if (item.serviceType && item.serviceType.trim()) {
    return item.serviceType.trim();
  }
  return item.category === "shop" ? "other_shop" : "general";
}

function parseMediaFromListing(item: ListingWithMedia): {
  photoUrl: string;
  mapUrl: string;
  cleanNotes: string;
} {
  const rawNotes = item.notes ?? "";
  let extractedPhoto = item.photoUrl ?? "";
  let extractedMap = item.mapUrl ?? "";

  const photoMatch = rawNotes.match(/\[PHOTO:([^\]]+)\]/i);
  if (!extractedPhoto && photoMatch?.[1]) {
    extractedPhoto = photoMatch[1].trim();
  }

  const mapMatch = rawNotes.match(/\[MAP:([^\]]+)\]/i);
  if (!extractedMap && mapMatch?.[1]) {
    extractedMap = mapMatch[1].trim();
  }

  const cleanNotes = rawNotes
    .replace(/\[PHOTO:[^\]]+\]/gi, "")
    .replace(/\[MAP:[^\]]+\]/gi, "")
    .replace(/\[SUB:[^\]]+\]/gi, "")
    .replace(/\[POPUP:[\s\S]*?\]/gi, "")
    .trim();

  return {
    photoUrl: extractedPhoto,
    mapUrl: extractedMap,
    cleanNotes,
  };
}

function getGoogleMapsHref(item: ListingWithMedia, explicitMapUrl: string): string {
  const trimmed = explicitMapUrl.trim();
  if (trimmed) {
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }
  const query = [item.name, item.address, item.townName, "Kerala"]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

function getMatchScore(item: ListingWithMedia, q: string): number {
  const name = item.name.toLowerCase();
  const address = item.address.toLowerCase();
  const town = item.townName.toLowerCase();
  const phone = item.phone.toLowerCase();
  const notes = (item.notes ?? "").toLowerCase();
  const subCat = resolveItemSubCategory(item).toLowerCase();

  if (name.startsWith(q)) return 0;

  const nameWords = name.split(/[\s,.-]+/);
  if (nameWords.some((w) => w.startsWith(q))) return 1;

  if (name.includes(q)) return 2;

  if (town.startsWith(q) || address.startsWith(q) || subCat.startsWith(q)) return 3;

  if (
    address.includes(q) ||
    town.includes(q) ||
    phone.includes(q) ||
    notes.includes(q) ||
    subCat.includes(q)
  ) {
    return 4;
  }

  return -1;
}

export function DirectoryList({
  section,
  listings,
  subCategories = [],
  selectedTownName,
}: {
  section: DirectorySectionMeta;
  listings: ListingWithMedia[];
  subCategories?: SubCategoryMeta[];
  selectedTownName: string | null;
}) {
  const [search, setSearch] = useState("");
  const [selectedSub, setSelectedSub] = useState<string>("all");
  const [cachedListings, setCachedListings] = useState<ListingWithMedia[]>([]);
  const [isOfflineView, setIsOfflineView] = useState(false);
  const [viewingPhoto, setViewingPhoto] = useState<{
    title: string;
    subtitle: string;
    photoUrl: string;
    mapHref: string;
  } | null>(null);

  const [activePopup, setActivePopup] = useState<PromoPopupConfig | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const cacheKey = `nattuvandi_dir_cache_${section.slug}_${selectedTownName ?? "all"}`;

  useEffect(() => {
    setSelectedSub("all");
  }, [section.slug, selectedTownName]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.navigator.onLine) return;

    let popupConfig: PromoPopupConfig | null = null;

    for (const item of listings ?? []) {
      const parsed = parsePopupFromNotes(item.notes);
      if (parsed && parsed.enabled) {
        popupConfig = parsed;
        break;
      }
    }

    if (!popupConfig) {
      try {
        const raw = window.localStorage.getItem(POPUP_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PromoPopupConfig;
          if (parsed && parsed.enabled) {
            popupConfig = parsed;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    if (popupConfig && popupConfig.enabled) {
      const shownKey = `nattuvandi_popup_seen_${popupConfig.updatedAt || "default"}`;
      const alreadySeenThisSession = window.sessionStorage.getItem(shownKey);
      if (!alreadySeenThisSession) {
        window.sessionStorage.setItem(shownKey, "1");
        setActivePopup(popupConfig);
        setSecondsLeft(popupConfig.seconds || 5);
      }
    }
  }, [listings]);

  useEffect(() => {
    if (!activePopup) return;
    if (secondsLeft <= 0) {
      setActivePopup(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activePopup, secondsLeft]);

  useEffect(() => {
    try {
      if (listings && listings.length > 0) {
        window.localStorage.setItem(cacheKey, JSON.stringify(listings));
        setCachedListings(listings);
        setIsOfflineView(false);
      } else {
        const saved = window.localStorage.getItem(cacheKey);
        if (saved) {
          const parsed = JSON.parse(saved) as ListingWithMedia[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCachedListings(parsed);
            setIsOfflineView(true);
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [cacheKey, listings]);

  useEffect(() => {
    const updateOfflineStatus = () => {
      try {
        const online = window.navigator.onLine;
        const saved = window.localStorage.getItem(cacheKey);
        if (!online && saved) {
          const parsed = JSON.parse(saved) as ListingWithMedia[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCachedListings(parsed);
            setIsOfflineView(true);
          }
        } else if (online && listings && listings.length > 0) {
          setIsOfflineView(false);
        }
      } catch {
        // Ignore storage errors
      }
    };

    window.addEventListener("offline", updateOfflineStatus);
    window.addEventListener("online", updateOfflineStatus);
    return () => {
      window.removeEventListener("offline", updateOfflineStatus);
      window.removeEventListener("online", updateOfflineStatus);
    };
  }, [cacheKey, listings]);

  const effectiveListings = useMemo(() => {
    const base = listings && listings.length > 0 ? listings : cachedListings;
    return base.filter((item) => !item.notes?.includes("[POPUP:"));
  }, [listings, cachedListings]);

  const subSectionItems = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of effectiveListings) {
      const sub = resolveItemSubCategory(item);
      counts.set(sub, (counts.get(sub) ?? 0) + 1);
    }

    const knownMap = new Map<string, SubCategoryMeta>();
    for (const s of subCategories) {
      knownMap.set(s.slug, s);
    }

    for (const [slug] of counts.entries()) {
      if (!knownMap.has(slug) && slug !== "general") {
        knownMap.set(slug, {
          slug,
          parentCategory: section.slug,
          name: slug
            .replace(/[-_]+/g, " ")
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          malayalam: slug,
          emoji: "🏷️",
          badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
        });
      }
    }

    const list = Array.from(knownMap.values()).map((meta) => ({
      ...meta,
      count: counts.get(meta.slug) ?? 0,
    }));

    return {
      list,
      totalCount: effectiveListings.length,
    };
  }, [effectiveListings, subCategories, section.slug]);

  const showSubSections =
    subSectionItems.list.length > 0 &&
    (section.slug === "shops" ||
      section.categories.includes("shop") ||
      subSectionItems.list.some((s) => s.count > 0));

  const visible = useMemo(() => {
    const bySub =
      selectedSub === "all"
        ? effectiveListings
        : effectiveListings.filter(
            (item) => resolveItemSubCategory(item) === selectedSub,
          );

    const ordered = [...bySub].sort((a, b) => {
      const ao = a.sortOrder ?? a.displayOrder ?? a.position ?? Number.MAX_SAFE_INTEGER;
      const bo = b.sortOrder ?? b.displayOrder ?? b.position ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.id - b.id;
    });

    const q = search.trim().toLowerCase();
    if (!q) return ordered;

    const scored = ordered
      .map((item, originalIndex) => ({
        item,
        originalIndex,
        score: getMatchScore(item, q),
      }))
      .filter((entry) => entry.score !== -1);

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.originalIndex - b.originalIndex;
    });

    return scored.map((entry) => entry.item);
  }, [effectiveListings, selectedSub, search]);

  return (
    <div className="space-y-4">
      {activePopup ? (
        <div
          role="dialog"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-emerald-700 px-4 py-2.5 text-white">
              <span className="text-xs font-extrabold tracking-wide">
                📢 പുതിയ അറിയിപ്പ് / സർവീസ്
              </span>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                  {secondsLeft}s
                </span>
                <button
                  type="button"
                  onClick={() => setActivePopup(null)}
                  aria-label="Close popup"
                  className="rounded-lg bg-white/15 px-2 py-0.5 text-xs font-bold hover:bg-white/25"
                >
                  ✕
                </button>
              </div>
            </div>

            {activePopup.photoUrl ? (
              <div className="bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePopup.photoUrl}
                  alt={activePopup.title || "Announcement"}
                  className="max-h-64 w-full object-contain"
                />
              </div>
            ) : null}

            <div className="p-4">
              {activePopup.title ? (
                <h3 className="text-base font-extrabold text-slate-900">
                  {activePopup.title}
                </h3>
              ) : null}
              {activePopup.message ? (
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700">
                  {activePopup.message}
                </p>
              ) : null}
              <p className="mt-3 text-[11px] text-slate-400">
                {secondsLeft} സെക്കൻഡിനുള്ളിൽ താനെ മാറും…
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
        <span className="text-xs font-bold text-emerald-950">
          നിങ്ങളുടെ കടയോ സർവീസിനോ നമ്പർ ചേർക്കണോ?
        </span>
        <a
          href={
            selectedSub !== "all"
              ? `/add-number?section=${encodeURIComponent(section.slug)}&sub=${encodeURIComponent(selectedSub)}${selectedTownName ? `&town=${encodeURIComponent(selectedTownName)}` : ""}`
              : `/add-number?section=${encodeURIComponent(section.slug)}${selectedTownName ? `&town=${encodeURIComponent(selectedTownName)}` : ""}`
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800"
        >
          <span>＋</span>
          <span>Add Number</span>
        </a>
      </div>

      {isOfflineView ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          📴 ഓഫ്‌ലൈൻ മോഡ്: മുമ്പ് ഓപ്പൺ ചെയ്ത് സേവ് ചെയ്ത ഫോൺ നമ്പറുകളും വിവരങ്ങളും കാണിക്കുന്നു.
        </div>
      ) : null}

      {showSubSections ? (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
              🗂️ വിഭാഗങ്ങൾ തിരഞ്ഞെടുക്കുക (Sub-Sections)
            </span>
            {selectedSub !== "all" ? (
              <button
                type="button"
                onClick={() => setSelectedSub("all")}
                className="text-[11px] font-bold text-emerald-700 hover:underline"
              >
                Show All ({subSectionItems.totalCount})
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setSelectedSub("all")}
              className={`group flex cursor-pointer flex-col items-center justify-between rounded-2xl border p-3.5 text-center transition ${
                selectedSub === "all"
                  ? "border-emerald-600 bg-emerald-700 text-white shadow-md"
                  : "border-slate-200/90 bg-white text-slate-800 shadow-sm hover:-translate-y-0.5 hover:border-emerald-300"
              }`}
            >
              <span className="text-2xl leading-none">📋</span>
              <span className="mt-2 block text-xs font-extrabold leading-snug break-words">
                എല്ലാം (All)
              </span>
              <span
                className={`mt-0.5 block text-[10px] leading-tight break-words ${
                  selectedSub === "all" ? "text-emerald-100" : "text-slate-500"
                }`}
              >
                All listings
              </span>
              <span
                className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  selectedSub === "all"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {subSectionItems.totalCount}
              </span>
            </button>

            {subSectionItems.list.map((sub) => {
              const active = selectedSub === sub.slug;
              return (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSub(sub.slug);
                    window.setTimeout(() => {
                      document
                        .getElementById("active-subsection-panel")
                        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                    }, 50);
                  }}
                  className={`group flex cursor-pointer flex-col items-center justify-between rounded-2xl border p-3.5 text-center transition ${
                    active
                      ? "border-emerald-600 bg-emerald-700 text-white shadow-md"
                      : "border-slate-200/90 bg-white text-slate-800 shadow-sm hover:-translate-y-0.5 hover:border-emerald-300"
                  }`}
                >
                  <span className="text-2xl leading-none">{sub.emoji}</span>
                  <span className="mt-2 block text-xs font-extrabold leading-snug break-words">
                    {sub.malayalam}
                  </span>
                  <span
                    className={`mt-0.5 block text-[10px] leading-tight break-words ${
                      active ? "text-emerald-100" : "text-slate-500"
                    }`}
                  >
                    {sub.name}
                  </span>
                  <span
                    className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {sub.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {selectedSub !== "all" ? (
        <div id="active-subsection-panel" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5">
          <div className="text-xs font-bold text-amber-950">
            <span>തിരഞ്ഞെടുത്ത വിഭാഗം: </span>
            <span className="font-extrabold">
              {subSectionItems.list.find((s) => s.slug === selectedSub)?.malayalam ??
                selectedSub}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/add-number?section=${encodeURIComponent(section.slug)}&sub=${encodeURIComponent(selectedSub)}${selectedTownName ? `&town=${encodeURIComponent(selectedTownName)}` : ""}`}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800"
            >
              <span>＋</span>
              <span>ഈ വിഭാഗത്തിൽ നമ്പർ ചേർക്കുക</span>
            </a>
            <button
              type="button"
              onClick={() => setSelectedSub("all")}
              className="cursor-pointer rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              എല്ലാം കാണുക
            </button>
          </div>
        </div>
      ) : null}

      <div className="relative flex items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Type 2–3 letters to find ${section.title.toLowerCase()} fast…`}
        />
        {search ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSearch("")}
          >
            Clear
          </Button>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          emoji={section.emoji}
          title={
            selectedSub !== "all"
              ? "ഈ വിഭാഗത്തിൽ നിലവിൽ വിവരങ്ങളൊന്നുമില്ല"
              : section.scope === "town" && selectedTownName
                ? `No ${section.title.toLowerCase()} listed in ${selectedTownName} yet`
                : `No ${section.title.toLowerCase()} found`
          }
          text={
            selectedSub !== "all"
              ? "മറ്റൊരു സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുകയോ 'എല്ലാം' ക്ലിക്ക് ചെയ്യുകയോ ചെയ്യുക."
              : section.scope === "town"
                ? "Try switching towns above or clearing your search. Admins can add new shops anytime."
                : "Try clearing your search. Admins can add new entries anytime."
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((item, idx) => {
            const cat = getDirectoryCategory(item.category);
            const subSlug = resolveItemSubCategory(item);
            const subMeta = subSectionItems.list.find((s) => s.slug === subSlug);
            const media = parseMediaFromListing(item);
            const mapsHref = getGoogleMapsHref(item, media.mapUrl);
            const waHref = getWhatsAppHref(
              item.phone,
              `നമസ്കാരം ${item.name}, നമ്മുടെ നാട് ആപ്പിലൂടെ ബന്ധപ്പെടുന്നതാണ്.`,
            );
            const alternating =
              idx % 2 === 0
                ? "border-slate-200 bg-white"
                : "border-blue-200 bg-[#EFF6FF]";

            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-4 shadow-sm ${alternating}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                          cat?.badgeClass ??
                          "bg-slate-100 text-slate-700 ring-slate-200"
                        }`}
                      >
                        <span aria-hidden="true">{cat?.emoji ?? "📌"}</span>
                        {cat?.name ?? item.category}
                      </span>

                      {subMeta ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200">
                          <span>{subMeta.emoji}</span>
                          <span>{subMeta.malayalam}</span>
                        </span>
                      ) : null}

                      {item.isGlobal ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                          🌐 All Towns (Common)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          📍 {item.townName}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 text-base font-extrabold text-slate-900">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">{item.address}</p>
                    {media.cleanNotes ? (
                      <p className="mt-1 text-xs text-slate-500">ℹ️ {media.cleanNotes}</p>
                    ) : null}
                    <p className="mt-2 font-mono text-sm font-bold text-slate-800">
                      📞 {displayPhone(item.phone)}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {media.photoUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setViewingPhoto({
                              title: item.name,
                              subtitle: item.address,
                              photoUrl: media.photoUrl,
                              mapHref: mapsHref,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                        >
                          <span>🖼️</span>
                          <span>ഫോട്ടോ കാണുക (Photo)</span>
                        </button>
                      ) : null}

                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                      >
                        <span>🗺️</span>
                        <span>Google Map Route</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <CallButton
                    mobile={item.phone}
                    label={`Call · ${displayPhone(item.phone)}`}
                    size="lg"
                    className="flex-1"
                  />
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <span>💬</span>
                      <span>WhatsApp</span>
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={viewingPhoto !== null}
        title={viewingPhoto?.title ?? "Photo Preview"}
        onClose={() => setViewingPhoto(null)}
      >
        {viewingPhoto ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">{viewingPhoto.subtitle}</p>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={viewingPhoto.photoUrl}
                alt={viewingPhoto.title}
                className="max-h-96 w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <a
                href={viewingPhoto.mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <span>🗺️</span>
                <span>Google Map Route തുറക്കുക</span>
              </a>
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewingPhoto(null)}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}