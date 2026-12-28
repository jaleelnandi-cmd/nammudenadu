"use client";
import { ScrollingNoticeBanner } from "@/components/ScrollingNoticeBanner";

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

const LISTING_SORT_MODE_KEY = "nammude_nadu_listing_sort_mode_v1";
type ListingSortMode = "manual" | "alpha_en" | "alpha_ml";

function getSubSectionVehicleImage(slug?: string, enLabel?: string, mlLabel?: string): string | null {
  const s = `${slug ?? ""} ${enLabel ?? ""} ${mlLabel ?? ""}`.toLowerCase();
  if (s.includes("auto") || s.includes("ഓട്ടോ")) return "/auto.png";
  if (s.includes("car") || s.includes("കാർ") || s.includes("taxi")) return "/car.png";
  if (s.includes("goods") || s.includes("ഗുഡ്സ്") || s.includes("lorry")) return "/goods-vehicle.png";
  if (s.includes("traveller") || s.includes("ട്രാവലർ") || s.includes("വാന") || s.includes("van")) return "/traveller.png";
  if (s.includes("bus") || s.includes("ബസ്")) return "/bus.png";
  return null;
}


function extractVehicleWorkingTime(notes?: string | null): string {
  if (!notes) return "";
  const cleaned = notes
    .replace(/\[SUB:[^\]]*\]/gi, "")
    .replace(/\[VEH:[^\]]*\]/gi, "")
    .trim();
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (lower.includes("day") && lower.includes("night")) return "Day & Night";
  if (lower.includes("night")) return "Night Only";
  if (lower.includes("day")) return "️ Day Only";
  return `${cleaned}`;
}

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

export const UNIVERSAL_ML_LABELS: Record<string, { ml: string; en: string }> = {
  all: { ml: "എല്ലാം", en: "All listings" },
  stationery: { ml: "സ്റ്റേഷനറി കട", en: "Stationery" },
  bakery: { ml: "ബേക്കറി", en: "Bakery" },
  supermarket: { ml: "സൂപ്പർമാർക്കറ്റ്", en: "Supermarket" },
  other_shop: { ml: "മറ്റു കടകൾ", en: "Other Shop" },
  hardware: { ml: "ഹാർഡ്‌വെയർ", en: "Hardware" },
  garments: { ml: "വസ്ത്രാലയം / ഗാർമെന്റ്സ്", en: "Garments" },
  grocery: { ml: "പലചരക്ക് കട", en: "Grocery" },
  medical: { ml: "മെഡിക്കൽ ഷോപ്പ്", en: "Medical Shop" },
  pharmacy: { ml: "ഫാർമസി", en: "Pharmacy" },
  hospital: { ml: "ആശുപത്രി", en: "Hospital" },
  clinic: { ml: "ക്ലിനിക്", en: "Clinic" },
  workshop: { ml: "വർക്ക്‌ഷോപ്പ്", en: "Workshop" },
  ac_service: { ml: "എസി സർവീസ്", en: "AC Service" },
  fridge_washing: { ml: "ഫ്രിഡ്ജ് & വാഷിംഗ് മെഷീൻ", en: "Fridge & Washing Machine" },
  dish_tv: { ml: "ഡിഷ് / ടിവി സർവീസ്", en: "Dish / TV Service" },
  cctv: { ml: "സിസിടിവി സർവീസ്", en: "CCTV Service" },
  other_service: { ml: "മറ്റു സർവീസുകൾ", en: "Other Services" },
};

function hasMalayalam(str: string | undefined | null): boolean {
  return /[\u0D00-\u0D7F]/.test(str ?? "");
}

function formatEnglishFromSlugOrLabel(raw: string | undefined | null, fallbackSlug?: string): string {
  const base = (raw && raw.trim()) || (fallbackSlug ?? "");
  if (!base || hasMalayalam(base)) {
    const cleanSlug = (fallbackSlug ?? base).replace(/[-_]+/g, " ").trim();
    return cleanSlug ? cleanSlug.replace(/\b\w/g, (ch) => ch.toUpperCase()) : "General";
  }
  return base.replace(/[-_]+/g, " ").trim().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function canonicalSubGroup(slug: string, ml: string, en: string): string {
  const k = (slug || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");
  if (
    k.includes("goods") ||
    k.includes("cargo") ||
    k.includes("lorry") ||
    ml.includes("??????") ||
    /goods|cargo|lorry/i.test(en)
  ) {
    return "group:goods";
  }
  if (k.includes("driving") || ml.includes("?????????") || /driving/i.test(en)) {
    return "group:driving-schools";
  }
  if (k.includes("heavy") || ml.includes("???????") || /heavy/i.test(en)) {
    return "group:heavy-vehicles";
  }
  return "slug:" + k;
}

function resolveStandardBilingualSub(meta: SubCategoryMeta): { ml: string; en: string } {
  const rawKey = (meta.slug || "").toLowerCase().trim().replace(/[_-]+/g, "-");
  const key = rawKey === "goods-vehicle" || rawKey === "goods-vehicles" ? "goods" : rawKey;
  const preset = UNIVERSAL_ML_LABELS[key];

  const en =
    (meta.name && !hasMalayalam(meta.name) ? meta.name.trim() : "") ||
    preset?.en ||
    formatEnglishFromSlugOrLabel(meta.name, meta.slug);

  const ml =
    (meta.malayalam && hasMalayalam(meta.malayalam) ? meta.malayalam.trim() : "") ||
    preset?.ml ||
    en;

  const cleanLabel = (v: string) => v.replace(/^[\s??\-??]+/u, "").replace(/\uFE0F/g, "").trim();
  return { ml: cleanLabel(ml), en: cleanLabel(en) };
}
function getSubLabelSizeClass(text: string | undefined | null, kind: "primary" | "secondary"): string {
  const len = (text ?? "").trim().length;
  if (kind === "primary") {
    if (len >= 28) return "text-[10px] font-extrabold leading-tight tracking-tight";
    if (len >= 18) return "text-[11px] font-extrabold leading-tight";
    return "text-xs font-extrabold leading-snug";
  }
  if (len >= 32) return "text-[9px] font-semibold leading-tight tracking-tight";
  if (len >= 20) return "text-[10px] font-semibold leading-tight";
  return "text-xs font-semibold leading-snug";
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
    const normCountSlug = (raw: string) => {
      const k = (raw || "").toLowerCase().trim().replace(/[_-]+/g, "-");
      if (k === "goods-vehicle" || k === "goods-vehicles" || k === "goods_vehicle") return "goods";
      if (k === "driving-school") return "driving-schools";
      return k;
    };
    for (const item of effectiveListings) {
      const sub = normCountSlug(resolveItemSubCategory(item));
      counts.set(sub, (counts.get(sub) ?? 0) + 1);
    }

    const knownMap = new Map<string, SubCategoryMeta>();

    if (section.slug === "vehicles" || section.slug === "nattu-vandi") {
      const defaultVehicles: SubCategoryMeta[] = [
        { slug: "auto", parentCategory: section.slug, name: "Auto", malayalam: "ഓട്ടോ", emoji: "", badgeClass: "bg-amber-100 text-amber-800 ring-amber-200" },
        { slug: "car", parentCategory: section.slug, name: "Car / Taxi", malayalam: "കാർ / ടാക്സി", emoji: "", badgeClass: "bg-sky-100 text-sky-800 ring-sky-200" },
        { slug: "goods", parentCategory: section.slug, name: "Goods Vehicle", malayalam: "ഗുഡ്സ് വാഹനം", emoji: "", badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
        { slug: "traveller", parentCategory: section.slug, name: "Traveller", malayalam: "ട്രാവലർ", emoji: "", badgeClass: "bg-violet-100 text-violet-800 ring-violet-200" },
        { slug: "bus", parentCategory: section.slug, name: "Tourist Bus", malayalam: "ടൂറിസ്റ്റ് ബസ്", emoji: "", badgeClass: "bg-rose-100 text-rose-800 ring-rose-200" },
      ];
      for (const dv of defaultVehicles) {
        knownMap.set(dv.slug, dv);
      }
    }

    const normalizeSubKey = (slug: string) => {
      const k = (slug || "").toLowerCase().trim().replace(/[_-]+/g, "-");
      if (k === "goods-vehicle" || k === "goods-vehicles" || k === "goods_vehicle") return "goods";
      if (k === "driving-school" || k === "driving_schools") return "driving-schools";
      return k;
    };
    const dedupedSubs = new Map();
    for (const s of subCategories) {
      const nk = normalizeSubKey(s.slug);
      const existing = dedupedSubs.get(nk);
      if (!existing) {
        dedupedSubs.set(nk, { ...s, slug: nk });
      } else {
        dedupedSubs.set(nk, {
          ...existing,
          name: existing.name || s.name,
          malayalam: existing.malayalam || s.malayalam,
        });
      }
    }
    for (const [nk, meta] of dedupedSubs.entries()) {
      const prev = knownMap.get(nk);
      knownMap.set(nk, prev ? { ...prev, ...meta, slug: nk } : meta);
    }

    for (const subMeta of subCategories) {
      if (!counts.has(subMeta.slug)) {
        counts.set(subMeta.slug, 0);
      }
    }

    for (const [slug] of counts.entries()) {
      if (!knownMap.has(slug) && slug !== "general") {
        knownMap.set(slug, {
          slug,
          parentCategory: section.slug,
          name: slug
            .replace(/[-_]+/g, " ")
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          malayalam: slug
            .replace(/[-_]+/g, " ")
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          emoji: "",
          badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
        });
      }
    }

    const list = Array.from(knownMap.values()).map((meta) => ({
      ...meta,
      count: counts.get(meta.slug) ?? 0,
    }));

    const grouped = new Map<string, (typeof list)[number]>();
    for (const entry of list) {
      const pair = resolveStandardBilingualSub(entry);
      const gk = canonicalSubGroup(entry.slug, pair.ml, pair.en);
      const prev = grouped.get(gk);
      if (!prev) {
        grouped.set(gk, entry);
      } else {
        grouped.set(gk, {
          ...prev,
          count: Math.max(prev.count ?? 0, entry.count ?? 0),
          emoji: prev.emoji || entry.emoji,
        });
      }
    }

    return {
      list: Array.from(grouped.values()),
      totalCount: effectiveListings.length,
    };
  }, [effectiveListings, subCategories, section.slug]);

  const showSubSections =
    subSectionItems.list.length > 0 || subCategories.length > 0;

  const visible = useMemo(() => {
    const bySub =
      selectedSub === "all"
        ? effectiveListings
        : effectiveListings.filter(
            (item) => { const a = resolveItemSubCategory(item).replace(/[_-]+/g, "-"); const b = selectedSub.replace(/[_-]+/g, "-"); return (a === "goods-vehicle" ? "goods" : a) === (b === "goods-vehicle" ? "goods" : b); },
          );

    let sortMode: ListingSortMode = "manual";
    try {
      const savedMode = window.localStorage.getItem(LISTING_SORT_MODE_KEY);
      if (savedMode === "alpha_en" || savedMode === "alpha_ml" || savedMode === "manual") {
        sortMode = savedMode;
      }
    } catch {}

    const ordered = [...bySub].sort((a, b) => {
      const ao = a.sortOrder ?? a.displayOrder ?? a.position ?? Number.MAX_SAFE_INTEGER;
      const bo = b.sortOrder ?? b.displayOrder ?? b.position ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;

      if (sortMode === "alpha_en") {
        const cmp = (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" });
        if (cmp !== 0) return cmp;
      } else if (sortMode === "alpha_ml") {
        const aMl = a.name || "";
        const bMl = b.name || "";
        const cmp = aMl.localeCompare(bMl, "ml", { sensitivity: "base" });
        if (cmp !== 0) return cmp;
      }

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
    <div >
      {activePopup ? (
        <div
          role="dialog"
          aria-live="polite"
          
        >
          <div >
            <div >
              <span >
                പുതിയ അറിയിപ്പ് / സർവീസ്
              </span>
              <div >
                <span >
                  {secondsLeft}s
                </span>
                <button
                  type="button"
                  onClick={() => setActivePopup(null)}
                  aria-label="Close popup"
                  
                >
                  </button>
              </div>
            </div>

            {activePopup.photoUrl ? (
              <div >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePopup.photoUrl}
                  alt={activePopup.title || "Announcement"}
                  
                />
              </div>
            ) : null}

            <div >
              {activePopup.title ? (
                <h3 >
                  {activePopup.title}
                </h3>
              ) : null}
              {activePopup.message ? (
                <p >
                  {activePopup.message}
                </p>
              ) : null}
              <p >
                {secondsLeft} സെക്കൻഡിനുള്ളിൽ താനെ മാറും…
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div >
        <span >
          നിങ്ങളുടെ കടയോ സർവീസിനോ നമ്പർ ചേർക്കണോ?
        </span>
        <a
          href={
            selectedSub !== "all"
              ? `/add-number?section=${encodeURIComponent(section.slug)}&sub=${encodeURIComponent(selectedSub)}${selectedTownName ? `&town=${encodeURIComponent(selectedTownName)}` : ""}`
              : `/add-number?section=${encodeURIComponent(section.slug)}${selectedTownName ? `&town=${encodeURIComponent(selectedTownName)}` : ""}`
          }
          className="rounded-xl border border-rose-400 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-700 shadow-xs transition hover:bg-rose-100"
        >
          <span>＋</span>
          <span>Add Number</span>
        </a>
      </div>

      {isOfflineView ? (
        <div >
          ഓഫ്‌ലൈൻ മോഡ്: മുമ്പ് ഓപ്പൺ ചെയ്ത് സേവ് ചെയ്ത ഫോൺ നമ്പറുകളും വിവരങ്ങളും കാണിക്കുന്നു.
        </div>
      ) : null}

      <div >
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

      {showSubSections && selectedSub === "all" ? (
        <div >
          <div >
            <span >
              ️ വിഭാഗങ്ങൾ തിരഞ്ഞെടുക്കുക (Sub-Sections)
            </span>
          </div>

          <div className="grid auto-rows-fr grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(() => {
              const subRowThemes = [
                "border-emerald-300 bg-emerald-50 text-emerald-950 hover:border-emerald-600 hover:bg-emerald-100 focus-visible:border-emerald-700 focus-visible:bg-emerald-100 active:border-2 active:border-emerald-800 active:bg-emerald-200",
                "border-rose-300 bg-rose-50 text-rose-950 hover:border-rose-600 hover:bg-rose-100 focus-visible:border-rose-700 focus-visible:bg-rose-100 active:border-2 active:border-rose-800 active:bg-rose-200",
                "border-sky-300 bg-sky-50 text-sky-950 hover:border-sky-600 hover:bg-sky-100 focus-visible:border-sky-700 focus-visible:bg-sky-100 active:border-2 active:border-sky-800 active:bg-sky-200",
                "border-amber-300 bg-amber-50 text-amber-950 hover:border-amber-600 hover:bg-amber-100 focus-visible:border-amber-700 focus-visible:bg-amber-100 active:border-2 active:border-amber-800 active:bg-amber-200",
                "border-violet-300 bg-violet-50 text-violet-950 hover:border-violet-600 hover:bg-violet-100 focus-visible:border-violet-700 focus-visible:bg-violet-100 active:border-2 active:border-violet-800 active:bg-violet-200",
              ];
              const allTheme = subRowThemes[0];

              return (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedSub("all")}
                    className={`group flex h-full min-h-[104px] flex-col items-center justify-center gap-1 rounded-2xl border px-2.5 py-3 text-center text-slate-950 shadow-sm ${allTheme}`}
                  >
                    <span className="text-base leading-none"></span>
                    <span
                      className="break-words text-xs font-extrabold leading-snug text-slate-950 group-active:font-black"
                      style={{ fontFamily: "'Manjari', sans-serif" }}
                    >
                      എല്ലാം (All)
                    </span>
                    <span className="break-words text-[10px] font-bold leading-tight text-slate-800">
                      All listings
                    </span>

                  </button>

                  {subSectionItems.list.map((sub, idx) => {
                    const slotIdx = idx + 1;
                    const rowTheme = subRowThemes[Math.floor(slotIdx / 3) % subRowThemes.length];
                    const pair = resolveStandardBilingualSub(sub);

                    return (
                      <button
                        key={sub.slug}
                        type="button"
                        onClick={() => {
                          setSelectedSub(sub.slug);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={`group flex h-full min-h-[104px] flex-col items-center justify-center gap-1 rounded-2xl border px-2.5 py-3 text-center text-slate-950 shadow-sm ${rowTheme}`}
                      >
                        <span
                          className="break-words text-xs font-extrabold leading-snug text-slate-950 group-active:font-black"
                          style={{ fontFamily: "'Manjari', sans-serif" }}
                        >
                          {pair.ml}
                        </span>
                        <span className={`line-clamp-2 break-words text-slate-800 ${getSubLabelSizeClass(pair.en, "secondary")}`}>{pair.en}</span>

                      </button>
                    );
                  })}
                </>
              );
            })()}
          </div>        </div>
      ) : null}

      {showSubSections && selectedSub !== "all" ? (() => {
        const activeSubMeta = subSectionItems.list.find((s) => s.slug === selectedSub);
        return (
          <div >
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 p-4 text-slate-900 shadow-md">
              <div >
                <div >
                  <span aria-hidden="true">{activeSubMeta?.emoji ?? "️"}</span>
                </div>
                <div>
                  <p >
                    {activeSubMeta?.malayalam ?? selectedSub}
                  </p>
                  <p >
                    {activeSubMeta?.name ?? selectedSub} · {activeSubMeta?.count ?? 0} listings
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSub("all")}
                className="bg-white/15 px-3 py-2 text-xs font-extrabold text-slate-900 hover:bg-white/25"
              >
                ← എല്ലാ വിഭാഗങ്ങളും
              </button>
            </div>

            
          </div>
        );
      })() : null}
{visible.length === 0 ? (
      <div>
        <ScrollingNoticeBanner page="folder" sectionSlug={section.slug} />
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
      </div>
      ) : (
        <ul >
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
                ? "border-slate-400 bg-white"
                : "border-blue-200 bg-[#EFF6FF]";

            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-4 shadow-sm ${alternating}`}
              >
                <div >
                  <div >
                    <div >
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                          cat?.badgeClass ??
                          "bg-slate-100 text-slate-700 ring-slate-200"
                        }`}
                      >
                        <span aria-hidden="true">{cat?.emoji ?? ""}</span>
                        {cat?.name ?? item.category}
                      </span>

                      {subMeta ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200">
                          <span>{subMeta.emoji}</span>
                          <span>{subMeta.malayalam}</span>
                        </span>
                      ) : null}

                      {item.isGlobal ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                          All Towns (Common)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          {item.townName}
                        </span>
                      )}
                    </div>

                    <h3 >
                      {item.name}
                    </h3>
                    <p >{item.address}</p>
                    {media.cleanNotes ? (
                      <p style={{ fontFamily: "var(--font-manjari), Manjari, sans-serif", color: "#1d4ed8" }} className="mt-1 text-xs font-normal leading-snug">{media.cleanNotes}</p>
                    ) : null}
                    <p style={{ fontFamily: "var(--font-manjari), Manjari, sans-serif" }} className="mt-2 text-sm font-extrabold tracking-wide text-slate-900 tabular-nums">
                      {displayPhone(item.phone)}
                    </p>

                    <div >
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
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                        >
                          <span>️</span>
                          <span>ഫോട്ടോ കാണുക (Photo)</span>
                        </button>
                      ) : null}

                      {String(item?.category || "").toLowerCase() === "vehicles" ? (
  extractVehicleWorkingTime(item?.notes) ? (
    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-950">
      {extractVehicleWorkingTime(item?.notes)}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
      Working hours not specified
    </span>
  )
) : (
  <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-50"
                      >
                        <span>️</span>
                        <span>Google Map Route</span>
                      </a>
)}
                    </div>
                  </div>
                </div>

                <div >
                  <CallButton
                    mobile={item.phone}
                    label={`Call · ${displayPhone(item.phone)}`}
                    size="lg"
                    
                  />
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-slate-900 shadow-sm hover:bg-emerald-700"
                    >
                      <span></span>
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
          <div >
            <p >{viewingPhoto.subtitle}</p>
            <div >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={viewingPhoto.photoUrl}
                alt={viewingPhoto.title}
                
              />
            </div>
            <div >
              <a
                href={viewingPhoto.mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="cd-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-slate-900 hover:bg-emerald-800"
              >
                <span>️</span>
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
export default DirectoryList;














