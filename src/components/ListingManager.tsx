"use client";

import React, {  useCallback, useEffect, useMemo, useState, type FormEvent  } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, EmptyState, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import type { DirectoryCategory, DirectorySection } from "@/db/schema";
import { ClientApiError, apiFetch, clearAdminToken } from "@/lib/client";
import {
  DIRECTORY_CATEGORIES,
  SERVICE_TYPES,
  getDirectoryCategory,
  getSubCategoriesForCategory,
  isGlobalDirectoryCategory,
} from "@/lib/directory";
import type { SubCategoryMeta } from "@/lib/directory";
import type { DirectoryListingDTO, TownDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

type CustomSectionItem = {
  id?: number;
  slug: string;
  title: string;
  titleMl?: string;
  parentSlug?: string | null;
  emoji?: string;
  isTownSpecific?: boolean;
  isActive?: boolean;
};

type FormState = {
  townId: string;
  category: string;
  serviceType: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  photoUrl: string;
  routeMap: string;
  isActive: boolean;
};
async function compressListingPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => reject(new Error("Could not load photo"));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("Could not read photo"));
    reader.readAsDataURL(file);
  });
}

const emptyForm = (defaultTownId: string): FormState => ({
  townId: defaultTownId,
  category: "shop",
  serviceType: "garments",
  name: "",
  address: "",
  phone: "",
  notes: "",
  photoUrl: "",
  routeMap: "",
  isActive: true,
});

function getLast9Digits(phone: unknown): string {
  try {
    const digits = String(phone ?? "").replace(/\D/g, "");
    return digits.length >= 9 ? digits.slice(-9) : "";
  } catch {
    return "";
  }
}

function toDbSectionArray(items: CustomSectionItem[]): DirectorySection[] {
  return items.map((s, idx) => ({
    id: s.id ?? idx + 1,
    slug: s.slug,
    title: s.title,
    titleMl: s.titleMl ?? s.title,
    parentSlug: s.parentSlug ?? null,
    emoji: s.emoji ?? "📌",
    isTownSpecific: Boolean(s.isTownSpecific ?? s.parentSlug === "shop"),
    sortOrder: 50,
    isActive: s.isActive !== false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
}

const VEHICLE_MAIN_CATEGORY = {
  slug: "vehicle" as unknown as DirectoryCategory,
  name: "Vehicles",
  malayalam: "വാഹനങ്ങൾ / നാട്ടുവണ്ടി",
  emoji: "🚗",
  scope: "town" as const,
  badgeClass: "bg-emerald-100 text-emerald-900 ring-emerald-200",
};

const VEHICLE_SUB_OPTIONS: SubCategoryMeta[] = [
  { slug: "auto", name: "Auto", malayalam: "ഓട്ടോ", emoji: "🛺", parentCategory: "vehicle", badgeClass: "bg-amber-100 text-amber-900" },
  { slug: "car", name: "Car", malayalam: "കാർ", emoji: "🚗", parentCategory: "vehicle", badgeClass: "bg-sky-100 text-sky-900" },
  { slug: "goods", name: "Goods Vehicle", malayalam: "ഗുഡ്സ് വാഹനം", emoji: "🚚", parentCategory: "vehicle", badgeClass: "bg-emerald-100 text-emerald-900" },
  { slug: "traveller", name: "Traveller", malayalam: "ട്രാവലർ", emoji: "🚐", parentCategory: "vehicle", badgeClass: "bg-indigo-100 text-indigo-900" },
  { slug: "bus", name: "Bus", malayalam: "ബസ്", emoji: "🚌", parentCategory: "vehicle", badgeClass: "bg-rose-100 text-rose-900" },
];

export function ListingManager({
  onSessionExpired,
  subAdminOnly = false,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
  subAdminOnly?: boolean;
}) {
  const [listings, setListings] = useState<DirectoryListingDTO[] | null>(null);
  const [towns, setTowns] = useState<TownDTO[]>([]);
  const [customSections, setCustomSections] = useState<CustomSectionItem[]>([]);
  const [hiddenSectionSlugs, setHiddenSectionSlugs] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem("a2kerala_hidden_sections_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  });
  const [sectionOverrides, setSectionOverrides] = useState<
    Record<string, { name: string; malayalam: string; emoji: string }>
  >({});

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [townFilter, setTownFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [subCatFilter, setSubCatFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [repeatsOnly, setRepeatsOnly] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);

  const [openAddEnabled, setOpenAddEnabled] = useState<boolean | null>(null);
  const [togglingOpenAdd, setTogglingOpenAdd] = useState(false);

  // Add / Edit Listing modal
  const [editing, setEditing] = useState<DirectoryListingDTO | "new" | null>(null);
  
  const [transferModal, setTransferModal] = useState<{ mode: "move" | "copy"; item: DirectoryListingDTO; targetCategory: string; targetSubCategory: string; targetTownId: string } | null>(null);
  const [moveDrafts, setMoveDrafts] = useState<Record<number, { category: string; subCategory: string }>>({});
const [form, setForm] = useState<FormState>(emptyForm(""));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Main Section Add / Edit modal
  const [secModalOpen, setSecModalOpen] = useState(false);
  const [secMode, setSecMode] = useState<"add" | "edit">("add");
  const [secTargetSlug, setSecTargetSlug] = useState<string>("shop");
  const [secName, setSecName] = useState("");
  const [secNameMl, setSecNameMl] = useState("");
  const [secEmoji, setSecEmoji] = useState("📂");
  const [secTownSpecific, setSecTownSpecific] = useState(true);
  const [secSaving, setSecSaving] = useState(false);
  const [secError, setSecError] = useState<string | null>(null);

  // Sub-Section Add / Edit modal
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subMode, setSubMode] = useState<"add" | "edit">("add");
  const [subParent, setSubParent] = useState<string>("shop");
  const [subTargetSlug, setSubTargetSlug] = useState<string>("garments");
  const [subName, setSubName] = useState("");
  const [subNameMl, setSubNameMl] = useState("");
  const [subEmoji, setSubEmoji] = useState("👕");
  const [subSaving, setSubSaving] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [listingRes, townRes] = await Promise.all([
        apiFetch<{ listings?: DirectoryListingDTO[] }>("/api/admin/listings"),
        apiFetch<{ towns?: TownDTO[] }>("/api/admin/towns"),
      ]);
      setListings(Array.isArray(listingRes?.listings) ? listingRes.listings : []);
      setTowns(Array.isArray(townRes?.towns) ? townRes.towns : []);
      setError(null);

      try {
        const secRes = await fetch("/api/admin/sections", { cache: "no-store" });
        if (secRes.ok) {
          const secData = await secRes.json();
          if (Array.isArray(secData?.sections)) {
            setCustomSections(secData.sections);
          }
        }
      } catch {
        // ignore if sections endpoint returns empty
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setListings((prev) => prev ?? []);
      setError(err instanceof Error ? err.message : "Could not load directory listings");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void load();
    void fetch("/api/open-add", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.enabled === "boolean") setOpenAddEnabled(d.enabled);
      })
      .catch(() => null);
  }, [load]);

  const allCategories = useMemo(() => {
    const isHidden = (slug: string) => hiddenSectionSlugs.includes(slug);
    const base = DIRECTORY_CATEGORIES.map((c) => {
      const ov = sectionOverrides[c.slug];
      return ov
        ? {
            ...c,
            name: ov.name || c.name,
            malayalam: ov.malayalam || c.malayalam,
            emoji: ov.emoji || c.emoji,
          }
        : c;
    });

    const extraMain = customSections
      .filter((s) => !s.parentSlug && s.isActive !== false)
      .filter((s) => !base.some((b) => b.slug === s.slug))
      .map((s) => ({
        slug: s.slug as DirectoryCategory,
        name: s.title,
        malayalam: s.titleMl || s.title,
        emoji: s.emoji || "📌",
        scope: (s.isTownSpecific ? "town" : "global") as "town" | "global",
        badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
      }));

    const hasVehicleAlready = base.some((b) => String(b.slug) === "vehicle" || String(b.slug) === "nattu-vandi");
    const vehicleCats = hasVehicleAlready ? [] : [VEHICLE_MAIN_CATEGORY];

    return [...base, ...vehicleCats, ...extraMain];
  }, [customSections, sectionOverrides]);

  const getCategoryMeta = useCallback(
    (slug: string) =>
      allCategories.find((c) => c.slug === slug) ?? getDirectoryCategory(slug),
    [allCategories],
  );

  const isGlobalCat = useCallback(
    (slug: string) => {
      const found = allCategories.find((c) => c.slug === slug);
      if (found) return found.scope === "global";
      return isGlobalDirectoryCategory(slug as DirectoryCategory);
    },
    [allCategories],
  );

  const VEHICLE_SLUGS = useMemo(() => new Set(["auto", "car", "goods", "goods-vehicle", "traveller", "bus"]), []);
  const dbCustomSections = useMemo(
    () => toDbSectionArray(customSections),
    [customSections],
  );

  const getSubListForParent = useCallback(
    (parentSlug: string) => {
      const list = getFilteredSubsForSection(parentSlug);
      return list.map((sub) => {
        const ov = sectionOverrides[sub.slug];
        return ov
          ? {
              ...sub,
              name: ov.name || sub.name,
              malayalam: ov.malayalam || sub.malayalam,
              emoji: ov.emoji || sub.emoji,
            }
          : sub;
      });
    },
    [dbCustomSections, sectionOverrides],
  );

  const availableSubCategories = useMemo(() => {
    const parent = catFilter === "all" ? "shop" : catFilter;
    return getSubListForParent(parent);
  }, [catFilter, getSubListForParent]);

  const allItems = listings ?? [];

  const last9CountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allItems) {
      const k = getLast9Digits(item.phone);
      if (k) map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [allItems]);

  const repeatCount = useMemo(
    () =>
      allItems.filter((item) => {
        const k = getLast9Digits(item.phone);
        return k ? (last9CountMap.get(k) ?? 0) > 1 : false;
      }).length,
    [allItems, last9CountMap],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (townFilter === "global" && !item.isGlobal) return false;
      if (
        townFilter !== "all" &&
        townFilter !== "global" &&
        String(item.townId ?? "") !== townFilter
      ) {
        return false;
      }
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (subCatFilter !== "all" && (item.serviceType || "") !== subCatFilter) return false;
      if (pendingOnly && item.isActive) return false;
      if (repeatsOnly) {
        const k = getLast9Digits(item.phone);
        if (!k || (last9CountMap.get(k) ?? 0) <= 1) return false;
      }
      if (q) {
        const hay = [
          item.name,
          item.phone,
          item.address,
          item.townName,
          item.category,
          item.serviceType,
          item.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  }, [allItems, townFilter, catFilter, subCatFilter, pendingOnly, repeatsOnly, last9CountMap, search]);

  function openNew() {
    const defaultTown =
      townFilter !== "all" && townFilter !== "global"
        ? townFilter
        : towns[0]
          ? String(towns[0].id)
          : "";
    setForm(emptyForm(defaultTown));
    setFormError(null);
    setEditing("new");
  }

  function getSectionSubOptions(catSlug: string): SubCategoryMeta[] {
    const clean = (catSlug || "").trim().toLowerCase();
    if (clean === "vehicle" || clean === "nattu-vandi" || clean === "vehicles") {
      return VEHICLE_SUB_OPTIONS;
    }
    return getFilteredSubsForSection(catSlug);
  }

    const [sectionOrder, setSectionOrder] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem("nammude_nadu_section_order_v1");
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  });

    const [homePreviewOpen, setHomePreviewOpen] = useState<boolean>(false);

  function moveSection(slug: string, direction: "up" | "down") {
    const base = allCategories.map((c) => c.slug);
    const current = sectionOrder.length > 0
      ? [...sectionOrder.filter((s) => base.includes(s)), ...base.filter((s) => !sectionOrder.includes(s))]
      : base;
    const idx = current.indexOf(slug);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setSectionOrder(next);
    try {
      window.localStorage.setItem("nammude_nadu_section_order_v1", JSON.stringify(next));
    } catch {}
  }

  const orderedCategories = useMemo(() => {
    if (!sectionOrder || sectionOrder.length === 0) return allCategories;
    const rank = new Map<string, number>();
    sectionOrder.forEach((slug, i) => rank.set(slug, i));
    return [...allCategories].sort((a, b) => {
      const ra = rank.has(a.slug) ? rank.get(a.slug)! : 9999;
      const rb = rank.has(b.slug) ? rank.get(b.slug)! : 9999;
      if (ra !== rb) return ra - rb;
      return 0;
    });
  }, [allCategories, sectionOrder]);

  function getFilteredSubsForSection(sectionSlug: string): SubCategoryMeta[] {
    const cleanSlug = (sectionSlug || "").trim().toLowerCase();
    const fromLib = getSubCategoriesForCategory(cleanSlug, customSections as never) || [];
    const fromCustom = (customSections || [])
      .filter((c) => {
        const p = String(c.parentSlug || "").trim().toLowerCase();
        return p === cleanSlug || (cleanSlug === "hospital" && p === "hospitals") || (cleanSlug === "hospitals" && p === "hospital");
      })
      .map((c) => ({
        slug: c.slug,
        name: c.title || c.slug,
        malayalam: c.titleMl || "",
        emoji: c.emoji || "📁",
        parentCategory: cleanSlug,
        badgeClass: "bg-emerald-100 text-emerald-900",
      }));

    const combined = [...fromLib, ...fromCustom];
    const seen = new Set<string>();
    const unique: SubCategoryMeta[] = [];
    for (const item of combined) {
      const key = item.slug.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
    }

    if (unique.length === 0 && (cleanSlug === "hospital" || cleanSlug === "hospitals")) {
      return [
        {
          slug: "laboratory",
          name: "Laboratory",
          malayalam: "ലാബ്",
          emoji: "🔬",
          parentCategory: cleanSlug,
          badgeClass: "bg-sky-100 text-sky-900",
        },
        {
          slug: "other",
          name: "Other",
          malayalam: "മറ്റുള്ളവ",
          emoji: "🏥",
          parentCategory: cleanSlug,
          badgeClass: "bg-slate-100 text-slate-900",
        },
      ];
    }

    return unique;
  }

  async function handleDownloadBackup() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/backup");
      if (!res.ok) throw new Error("Failed to download backup.");
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `nammudenadu-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("Backup file downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backup download failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRestoreBackupFile(file: File) {
    if (!window.confirm("Restore all data from this backup file into their respective sections?")) {
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result?.error || "Failed to restore backup.");
      setNotice(
        `Restored: ${result?.restored?.sections ?? 0} sections/sub-sections, ${result?.restored?.towns ?? 0} towns, ${result?.restored?.listings ?? 0} listings.`
      );
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or corrupted backup file.");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(item: DirectoryListingDTO) {
    setForm({
      townId: item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
      category: item.category,
      serviceType: item.serviceType || "garments",
      name: item.name,
      address: item.address || "",
      phone: item.phone || "",
      notes: item.notes || "",
      photoUrl: (item as unknown as { photoUrl?: string | null }).photoUrl || "",
      routeMap: (item as unknown as { routeMap?: string | null }).routeMap || "",
      isActive: Boolean(item.isActive),
    });
    setFormError(null);
    setEditing(item);
  }

  async function saveForm(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError(null);
    try {
      const isGlobal = isGlobalCat(form.category);
      const payload: Record<string, unknown> = {
        category: form.category,
        isGlobal,
        townId: isGlobal ? null : form.townId ? Number(form.townId) : null,
        serviceType: form.serviceType || null,
        name: form.name.trim(),
        address: (form.address || "").trim(),
        phone: form.phone.trim(),
        notes: form.notes.trim(),
        photoUrl: form.photoUrl.trim() || null,
        routeMap: form.routeMap.trim() || null,
        isActive: true,
      };
      if (editing === "new") {
        await apiFetch("/api/admin/listings", { method: "POST", json: payload });
        setNotice(`Added "${form.name.trim()}".`);
      } else {
        await apiFetch(`/api/admin/listings/${editing.id}`, { method: "PATCH", json: payload });
        setNotice(`Updated "${form.name.trim()}".`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save listing");
    } finally {
      setSaving(false);
    }
  }

  async function quickMove(
    item: DirectoryListingDTO,
    nextCategory: string,
    nextTownIdRaw: string,
    nextSubCategory?: string | null,
  ) {
    setBusyId(item.id);
    setError(null);
    try {
      const isGlobal = isGlobalCat(nextCategory);
      const nextTownId = isGlobal ? null : nextTownIdRaw ? Number(nextTownIdRaw) : item.townId;
      await apiFetch(`/api/admin/listings/${item.id}`, {
        method: "PATCH",
        json: {
          category: nextCategory,
          ...(nextSubCategory !== undefined ? { serviceType: nextSubCategory } : {}),
          isGlobal,
          townId: nextTownId,
        },
      });
      setNotice(`Moved "${item.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move item");
    } finally {
      setBusyId(null);
    }
  }
  async function quickCopy(
    item: DirectoryListingDTO,
    targetCategory: string,
    targetSubCategory: string | null,
    targetTownIdRaw: string,
  ) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const catSlug = targetCategory || item.category;
      const isGlobal = isGlobalCat(catSlug);
      const nextTownId = isGlobal ? null : targetTownIdRaw ? Number(targetTownIdRaw) : item.townId;
      await apiFetch("/api/admin/listings", {
        method: "POST",
        json: {
          townId: nextTownId,
          isGlobal,
          category: catSlug,
          serviceType: targetSubCategory || item.serviceType || null,
          name: item.name,
          phone: item.phone,
          address: item.address || "Nandi Bazar",
          notes: item.notes ?? null,
          isActive: item.isActive,
        },
      });
      setNotice(`Copied "${item.name}" to ${catSlug}${targetSubCategory ? ` / ${targetSubCategory}` : ""}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not copy item");
    } finally {
      setBusyId(null);
    }
  }

  async function approveListing(item: DirectoryListingDTO) {
    setBusyId(item.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, {
        method: "PATCH",
        json: { isActive: true },
      });
      setNotice(`Approved "${item.name}" — now visible on public directory.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve listing");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: DirectoryListingDTO) {
    if (subAdminOnly) return;
    setBusyId(item.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, { method: "DELETE" });
      setNotice(`Deleted "${item.name}".`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not delete listing");
    } finally {
      setBusyId(null);
    }
  }

  const [downloadingBackup, setDownloadingBackup] = useState(false);

  async function downloadBackup() {
    setDownloadingBackup(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/backup", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Could not download backup");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `nammudenadu-backup-${today}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setNotice("Backup JSON downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download backup");
    } finally {
      setDownloadingBackup(false);
    }
  }

  const [splashModalOpen, setSplashModalOpen] = useState(false);
  const [splashEnabled, setSplashEnabled] = useState(false);
  const [splashSeconds, setSplashSeconds] = useState<number>(5);
  const [splashTitle, setSplashTitle] = useState("");
  const [splashMessage, setSplashMessage] = useState("");
  const [splashMediaType, setSplashMediaType] = useState<"none" | "image" | "video">("none");
  const [splashMediaUrl, setSplashMediaUrl] = useState("");
  const [splashSaving, setSplashSaving] = useState(false);

  async function openSplashModal() {
    try {
      const r = await fetch("/api/intro-splash", { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        if (d?.config) {
          setSplashEnabled(Boolean(d.config.enabled));
          setSplashSeconds(Number(d.config.seconds) >= 1 ? Math.min(Math.round(Number(d.config.seconds)), 60) : 5);
          setSplashTitle(d.config.title || "");
          setSplashMessage(d.config.message || "");
          setSplashMediaType(
            d.config.mediaType === "video" || d.config.mediaType === "image"
              ? d.config.mediaType
              : "none",
          );
          setSplashMediaUrl(d.config.mediaUrl || "");
        }
      }
    } catch {
      // ignore
    }
    setSplashModalOpen(true);
  }

  function handleSplashFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const isVideo = file.type.startsWith("video/");
    if (isVideo) {
      if (file.size > 3 * 1024 * 1024) {
        setError("Video file is large. Please pick a short clip under 3MB.");
        return;
      }
      setSplashMediaType("video");
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setSplashMediaUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    // Compress image via canvas so it saves cleanly to DB and shows fast on every phone
    const imgReader = new FileReader();
    imgReader.onload = () => {
      if (typeof imgReader.result !== "string") return;
      const img = new Image();
      img.onload = () => {
        const maxSide = 900;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", 0.78);
          setSplashMediaType("image");
          setSplashMediaUrl(compressed);
        } else {
          setSplashMediaType("image");
          setSplashMediaUrl(imgReader.result as string);
        }
      };
      img.src = imgReader.result;
    };
    imgReader.readAsDataURL(file);
  }

  async function saveSplashConfig(e: FormEvent) {
    e.preventDefault();
    setSplashSaving(true);
    try {
      await apiFetch("/api/intro-splash", {
        method: "POST",
        json: {
          enabled: splashEnabled,
          seconds: Math.min(Math.max(Math.round(Number(splashSeconds) || 5), 1), 60),
          title: splashTitle,
          message: splashMessage,
          mediaType: splashMediaType,
          mediaUrl: splashMediaUrl,
        },
      });
      setSplashModalOpen(false);
      setNotice("Saved app launch info / ad screen settings.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save launch screen");
    } finally {
      setSplashSaving(false);
    }
  }

  async function toggleOpenAdd() {
    setTogglingOpenAdd(true);
    try {
      const nextVal = !(openAddEnabled !== false);
      const res = await apiFetch<{ enabled?: boolean }>("/api/open-add", {
        method: "POST",
        json: { enabled: nextVal },
      });
      const updated = typeof res?.enabled === "boolean" ? res.enabled : nextVal;
      setOpenAddEnabled(updated);
      setNotice(updated ? "Public Open Add is ON." : "Public Open Add is STOPPED.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Open Add setting");
    } finally {
      setTogglingOpenAdd(false);
    }
  }

  function openAddSectionModal() {
    setSecMode("add");
    setSecTargetSlug(catFilter === "all" ? "shop" : catFilter);
    setSecName("");
    setSecNameMl("");
    setSecEmoji("📂");
    setSecTownSpecific(true);
    setSecError(null);
    setSecModalOpen(true);
  }

  function openEditSectionModal() {
    const slug = catFilter === "all" ? allCategories[0]?.slug ?? "shop" : catFilter;
    const meta = getCategoryMeta(slug);
    setSecMode("edit");
    setSecTargetSlug(slug);
    setSecName(meta?.name ?? slug);
    setSecNameMl(meta?.malayalam ?? "");
    setSecEmoji(meta?.emoji ?? "📌");
    setSecTownSpecific(meta ? meta.scope === "town" : true);
    setSecError(null);
    setSecModalOpen(true);
  }

  async function submitSectionModal(e: FormEvent) {
    e.preventDefault();
    if (!secName.trim()) {
      setSecError("Enter section name.");
      return;
    }
    setSecSaving(true);
    setSecError(null);
    try {
      if (secMode === "add") {
        const res = await fetch("/api/admin/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: secName.trim(),
            titleMl: secNameMl.trim() || secName.trim(),
            parentSlug: null,
            emoji: secEmoji.trim() || "📌",
            isTownSpecific: secTownSpecific,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const slug =
          data?.section?.slug ||
          secName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_");
        setCustomSections((prev) => [
          ...prev.filter((s) => s.slug !== slug),
          {
            slug,
            title: secName.trim(),
            titleMl: secNameMl.trim() || secName.trim(),
            parentSlug: null,
            emoji: secEmoji.trim() || "📌",
            isTownSpecific: secTownSpecific,
            isActive: true,
          },
        ]);
        setCatFilter(slug);
        setNotice(`Added section "${secName.trim()}".`);
      } else {
        await fetch("/api/admin/sections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: secTargetSlug,
            title: secName.trim(),
            titleMl: secNameMl.trim() || secName.trim(),
            parentSlug: null,
            emoji: secEmoji.trim() || "📌",
          }),
        }).catch(() => null);

        setSectionOverrides((prev) => ({
          ...prev,
          [secTargetSlug]: {
            name: secName.trim(),
            malayalam: secNameMl.trim() || secName.trim(),
            emoji: secEmoji.trim() || "📌",
          },
        }));
        setCustomSections((prev) =>
          prev.map((s) =>
            s.slug === secTargetSlug
              ? {
                  ...s,
                  title: secName.trim(),
                  titleMl: secNameMl.trim() || secName.trim(),
                  emoji: secEmoji.trim() || "📌",
                }
              : s,
          ),
        );
        setNotice(`Updated section "${secName.trim()}".`);
      }
      setSecModalOpen(false);
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not save section");
    } finally {
      setSecSaving(false);
    }
  }

  function openAddSubSectionModal() {
    const parent = catFilter === "all" ? "shop" : catFilter;
    setSubMode("add");
    setSubParent(parent);
    setSubName("");
    setSubNameMl("");
    setSubEmoji("👕");
    setSubError(null);
    setSubModalOpen(true);
  }

  function openEditSubSectionModal() {
    const parent = catFilter === "all" ? "shop" : catFilter;
    const list = getSubListForParent(parent);
    const chosen =
      subCatFilter !== "all"
        ? list.find((x) => x.slug === subCatFilter) ?? list[0]
        : list[0];
    setSubMode("edit");
    setSubParent(parent);
    setSubTargetSlug(chosen?.slug ?? "garments");
    setSubName(chosen?.name ?? "");
    setSubNameMl(chosen?.malayalam ?? "");
    setSubEmoji(chosen?.emoji ?? "📌");
    setSubError(null);
    setSubModalOpen(true);
  }

  async function handleDeleteSectionOrSubSection(kind: "section" | "subsection") {
    const slug = kind === "section" ? secTargetSlug : subTargetSlug;
    if (!slug) return;
    const label = kind === "section" ? "section" : "sub-section";
    if (!window.confirm(`Remove this ${label} ("${slug}")?`)) return;

    if (kind === "section") {
      setSecSaving(true);
      setSecError("");
    } else {
      setSubSaving(true);
      setSubError("");
    }

    try {
      await fetch(`/api/admin/sections?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      }).catch(() => null);
    } finally {
      setHiddenSectionSlugs((prev) => {
        const next = prev.includes(slug) ? prev : [...prev, slug];
        try {
          window.localStorage.setItem("a2kerala_hidden_sections_v1", JSON.stringify(next));
        } catch {
          // ignore storage error
        }
        return next;
      });
      setCustomSections((prev) =>
        prev.filter((s) => s.slug !== slug && (kind === "section" ? s.parentSlug !== slug : true)),
      );
      setSectionOverrides((prev) => {
        const next = { ...prev };
        delete next[slug];
        return next;
      });
      if (kind === "section" && catFilter === slug) {
        setCatFilter("all");
      }
      if (kind === "subsection" && subCatFilter === slug) {
        setSubCatFilter("all");
      }
      if (kind === "section") {
        setSecSaving(false);
        setSecModalOpen(false);
      } else {
        setSubSaving(false);
        setSubModalOpen(false);
      }
      window.location.reload();
    }
  }
  async function submitSubSectionModal(e: FormEvent) {
    e.preventDefault();
    if (!subName.trim()) {
      setSubError("Enter sub-section name.");
      return;
    }
    setSubSaving(true);
    setSubError(null);
    try {
      if (subMode === "add") {
        const res = await fetch("/api/admin/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: subName.trim(),
            titleMl: subNameMl.trim() || subName.trim(),
            parentSlug: subParent,
            emoji: subEmoji.trim() || "📌",
            isTownSpecific: subParent === "shop",
          }),
        });
        const data = await res.json().catch(() => ({}));
        const slug =
          data?.section?.slug ||
          subName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_");
        setCustomSections((prev) => [
          ...prev.filter((s) => s.slug !== slug),
          {
            slug,
            title: subName.trim(),
            titleMl: subNameMl.trim() || subName.trim(),
            parentSlug: subParent,
            emoji: subEmoji.trim() || "📌",
            isTownSpecific: subParent === "shop",
            isActive: true,
          },
        ]);
        setSubCatFilter(slug);
        setNotice(`Added sub-section "${subName.trim()}".`);
      } else {
        await fetch("/api/admin/sections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: subTargetSlug,
            title: subName.trim(),
            titleMl: subNameMl.trim() || subName.trim(),
            parentSlug: subParent,
            emoji: subEmoji.trim() || "📌",
          }),
        }).catch(() => null);

        setSectionOverrides((prev) => ({
          ...prev,
          [subTargetSlug]: {
            name: subName.trim(),
            malayalam: subNameMl.trim() || subName.trim(),
            emoji: subEmoji.trim() || "📌",
          },
        }));
        setCustomSections((prev) =>
          prev.map((s) =>
            s.slug === subTargetSlug
              ? {
                  ...s,
                  title: subName.trim(),
                  titleMl: subNameMl.trim() || subName.trim(),
                  emoji: subEmoji.trim() || "📌",
                }
              : s,
          ),
        );
        setNotice(`Updated sub-section "${subName.trim()}".`);
      }
      setSubModalOpen(false);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Could not save sub-section");
    } finally {
      setSubSaving(false);

    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Directory &amp; Numbers</h2>
          <p className="text-xs text-slate-500">
            {listings === null
              ? "Loading numbers…"
              : `Showing ${visible.length} of ${allItems.length} numbers`}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={openAddSectionModal}>
            + Section
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={openEditSectionModal}>
            Edit Section
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={openAddSubSectionModal}>
            + Sub-Section
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={openEditSubSectionModal}>
            Edit Sub
          </Button>
          <Button
            type="button"
            variant={homePreviewOpen ? "primary" : "outline"}
            size="sm"
            onClick={() => setHomePreviewOpen((v) => !v)}
          >
            🏠 Home Page Preview {homePreviewOpen ? "▲" : "▼"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openSplashModal()}
          >
            🎬 Intro / Ad
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={downloadingBackup}
            onClick={() => void downloadBackup()}
          >
            📥 Backup
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            + Add Number
          </Button>
        </div>
      </div>

      {error ? <Alert kind="error">{error}</Alert> : null}
      {notice ? <Alert kind="success">{notice}</Alert> : null}

      {/* Total Numbers -> Section Menu + Open Add Toggle */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSectionMenuOpen((o) => !o)}
            className="rounded-xl bg-white px-4 py-2.5 text-left shadow-sm ring-1 ring-slate-200 hover:bg-white/60"
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Total Numbers — Click for Section Menu
            </div>
            <div className="text-xl font-black text-slate-900">
              {allItems.length}{" "}
              <span className="text-xs font-semibold text-emerald-700">
                ({sectionMenuOpen ? "Hide ▲" : "Sections ▼"})
              </span>
            </div>
          </button>

          <button
            type="button"
            disabled={togglingOpenAdd}
            onClick={() => void toggleOpenAdd()}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
              openAddEnabled === false
                ? "bg-rose-700 text-slate-900 hover:bg-rose-800"
                : "bg-amber-100 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200"
            }`}
          >
            {togglingOpenAdd
              ? "Updating…"
              : openAddEnabled === false
                ? "⛔ Open Add Stopped (Allow)"
                : "🛑 Stop Open Add"}
          </button>
        </div>

        {sectionMenuOpen ? (
          <div className="mt-3 rounded-2xl border border-emerald-200 bg-white/40 p-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                Sections (Home Card View · Quick Edit / Delete)
              </span>
              <button
                type="button"
                onClick={() => setSectionMenuOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close ▲
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {allCategories.map((c) => {
                const active = catFilter === c.slug;
                const count = (typeof listings !== "undefined" && Array.isArray(listings) ? listings.filter((it) => it.category === c.slug).length : 0);
                const subs = getFilteredSubsForSection(c.slug);
                return (
                  <div
                    key={c.slug}
                    className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                      active
                        ? "border-emerald-600 bg-emerald-600 text-slate-900 shadow-sm"
                        : "border-slate-200 bg-white text-slate-900 hover:border-emerald-400"
                    }`}
                  >
                    <button
                      type="button"
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                      className="flex w-full flex-col items-center text-center"
                    >
                      <span className="text-2xl leading-none">{c.emoji}</span>
                      <span className="mt-2 line-clamp-1 text-sm font-bold">
                        {c.malayalam || c.name}
                      </span>
                      <span
                        className={`mt-0.5 line-clamp-1 text-xs ${
                          active ? "text-emerald-100" : "text-slate-500"
                        }`}
                      >
                        {c.name} · {count}
                      </span>
                    </button>

                    <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          active
                            ? "bg-emerald-700 text-slate-900 hover:bg-emerald-800"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Remove folder/section "${c.name}" (${c.slug})?`)) return;
                          try {
                            await fetch(`/api/admin/sections?slug=${encodeURIComponent(c.slug)}`, {
                              method: "DELETE",
                            }).catch(() => null);
                          } finally {
                            setHiddenSectionSlugs((prev) => {
                              const next = prev.includes(c.slug) ? prev : [...prev, c.slug];
                              try {
                                window.localStorage.setItem("a2kerala_hidden_sections_v1", JSON.stringify(next));
                              } catch {}
                              return next;
                            });
                            setCustomSections((prev) =>
                              prev.filter((s) => s.slug !== c.slug && s.parentSlug !== c.slug),
                            );
                            if (catFilter === c.slug) setCatFilter("all");
                          }
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          active
                            ? "bg-red-600 text-slate-900 hover:bg-red-700"
                            : "bg-red-50 text-red-700 hover:bg-red-100"
                        }`}
                      >
                        Delete
                      </button>
                    </div>

                    {subs.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                        {subs.slice(0, 6).map((sub) => (
                          <span
                            key={sub.slug}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                              active
                                ? "bg-emerald-700/80 text-emerald-50"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            <button
                              type="button"
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                              className="hover:underline"
                            >
                              {sub.malayalam || sub.name}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Delete sub-section "${sub.name}"?`)) return;
                                try {
                                  await fetch(
                                    `/api/admin/sections?slug=${encodeURIComponent(sub.slug)}`,
                                    { method: "DELETE" },
                                  );
                                } catch {
                                  // keep local hide
                                }
                                setHiddenSectionSlugs((prev) =>
                                  prev.includes(sub.slug) ? prev : [...prev, sub.slug],
                                );
                                setCustomSections((prev) =>
                                  prev.filter((s) => s.slug !== sub.slug),
                                );
                              }}
                              title="Delete sub-section"
                              className="font-bold text-red-600 hover:text-red-800"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Filters + Repeat 9-digit toggle */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          placeholder="Search name, phone, town…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={townFilter} onChange={(e) => setTownFilter(e.target.value)}>
          <option value="all">All Towns &amp; Common</option>
          <option value="global">🌐 Common (All Towns)</option>
          {towns.map((t) => (
            <option key={t.id} value={String(t.id)}>
              📍 {t.name}
            </option>
          ))}
        </Select>
        <Select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setSubCatFilter("all");
          }}
        >
          <option value="all">All Sections</option>
          {allCategories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.emoji} {c.name}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={subCatFilter}
            onChange={(e) => setSubCatFilter(e.target.value)}
            className="min-w-[165px] flex-1"
          >
            <option value="all">All Sub-Sections</option>
            {availableSubCategories.map((sub) => (
              <option key={sub.slug} value={sub.slug}>
                {sub.emoji} {sub.name}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setPendingOnly((v) => !v)}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              pendingOnly
                ? "bg-amber-600 text-slate-900"
                : "bg-white text-amber-950 ring-1 ring-amber-300 hover:bg-amber-100"
            }`}
          >
            ⏳ Pending ({allItems.filter((x) => !x.isActive).length})
          </button>
          <button
            type="button"
            onClick={() => setRepeatsOnly((v) => !v)}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              repeatsOnly
                ? "bg-rose-700 text-slate-900"
                : "bg-rose-50 text-rose-900 ring-1 ring-rose-200 hover:bg-rose-100"
            }`}
          >
            🔁 Repeats ({repeatCount})
          </button>
        </div>
      </div>

      {/* Listings */}
      {listings === null ? (
        <div className="flex justify-center py-10 text-slate-400">
          <Spinner />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          emoji="📒"
          title="No numbers match current filter"
          text="Clear search/filters or click + Add Number."
          action={<Button onClick={openNew}>+ Add Number</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map((item, idx) => {
            const cat = getCategoryMeta(item.category);
            const l9 = getLast9Digits(item.phone);
            const isRepeat9 = Boolean(l9 && (last9CountMap.get(l9) ?? 0) > 1);
            const rowBg = isRepeat9
              ? "bg-rose-50 border-rose-300 ring-1 ring-rose-200"
              : idx % 2 === 0
                ? "bg-white border-slate-200"
                : "bg-sky-100 border-sky-200";

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 shadow-sm transition ${rowBg}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-2 text-xs font-extrabold text-slate-900">
                        #{idx + 1}
                      </span>
                      <span className="font-extrabold text-slate-900">{item.name}</span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {cat?.emoji ?? "📌"} {cat?.name ?? item.category}
                      </span>
                      {item.townName ? (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                          📍 {item.townName}
                        </span>
                      ) : (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 ring-1 ring-sky-200">
                          🌐 Common
                        </span>
                      )}
                      {!item.isActive ? (
                        <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-extrabold text-slate-900">
                          ⏳ Pending Approval
                        </span>
                      ) : null}
                      {isRepeat9 ? (
                        <span className="rounded-full bg-rose-700 px-2 py-0.5 text-[11px] font-extrabold text-slate-900">
                          ⚠ Same Last 9 Digits ({l9})
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 text-sm font-bold text-slate-800">
                      📞 {displayPhone(item.phone) || item.phone}
                    </div>
                    {item.address ? (
                      <div className="mt-0.5 truncate whitespace-nowrap text-xs font-medium text-slate-600">
                        📍 {item.address}
                      </div>
                    ) : null}
                  </div>

                  {/* Quick Move + Copy + Edit + Delete */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                      className="rounded-lg border border-emerald-400 bg-white px-2.5 py-1 text-xs font-extrabold text-emerald-950 hover:bg-emerald-100"
                    >
                      Move / Copy
                    </button>                    {(() => {
                      const draft = moveDrafts[item.id] ?? {
                        category: item.category,
                        subCategory: item.serviceType || "",
                      };
                      const subsForDraft = getSectionSubOptions(draft.category);
                      return (
                        <>
                          <select
                            aria-label="Move section"
                            disabled={busyId === item.id}
                            value={draft.category}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const nextSubs = getSectionSubOptions(nextCat);
                              setMoveDrafts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  category: nextCat,
                                  subCategory: nextSubs[0]?.slug || "",
                                },
                              }));
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                          >
                            {allCategories.map((c) => (
                              <option key={c.slug} value={c.slug}>
                                Move → {c.name}
                              </option>
                            ))}
                          </select>

                          {subsForDraft.length > 0 ? (
                            <select
                              aria-label="Move sub-section"
                              disabled={busyId === item.id}
                              value={draft.subCategory}
                              onChange={(e) => {
                                const nextSub = e.target.value;
                                setMoveDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    category: draft.category,
                                    subCategory: nextSub,
                                  },
                                }));
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                            >
                              <option value="">Sub-Section</option>
                              {subsForDraft.map((sub) => (
                                <option key={sub.slug} value={sub.slug}>
                                  Sub → {sub.name}
                                </option>
                              ))}
                            </select>
                          ) : null}

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() =>
                              void quickMove(
                                item,
                                draft.category,
                                item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
                                draft.subCategory || null,
                              )
                            }
                            className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            Move
                          </button>
                        </>
                      );
                    })()}{getSectionSubOptions(item.category).length > 0 ? (
                      <select
                        aria-label="Move sub-section"
                        disabled={busyId === item.id}
                        value={item.serviceType || ""}
                        onChange={(e) =>
                          void quickMove(
                            item,
                            item.category,
                            item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
                            e.target.value || null,
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                      >
                        <option value="">Sub-Section</option>
                        {getSectionSubOptions(item.category).map((sub) => (
                          <option key={sub.slug} value={sub.slug}>
                            Sub → {sub.name}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    <select
                      aria-label="Copy to section"
                      disabled={busyId === item.id}
                      value=""
                      onChange={(e) => {
                        const targetCat = e.target.value;
                        if (!targetCat) return;
                        const subs = getSectionSubOptions(targetCat);
                        void quickCopy(
                          item,
                          targetCat,
                          subs[0]?.slug ?? item.serviceType ?? null,
                          item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
                        );
                      }}
                      className="rounded-lg border border-sky-300 bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-900"
                    >
                      <option value="">Copy to Section...</option>
                      {allCategories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          Copy → {c.name}
                        </option>
                      ))}
                    </select>

                    {!isGlobalCat(item.category) && towns.length > 0 ? (
                      <select
                        aria-label="Move town"
                        disabled={busyId === item.id}
                        value={item.townId ? String(item.townId) : ""}
                        onChange={(e) => void quickMove(item, item.category, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                      >
                        {towns.map((t) => (
                          <option key={t.id} value={String(t.id)}>
                            Town: {t.name}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    {!item.isActive ? (
                      <Button
                        type="button"
                        size="sm"
                        loading={busyId === item.id}
                        onClick={() => void approveListing(item)}
                      >
                        ✅ Approve
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => openEdit(item)}
                    >
                      Edit
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={busyId === item.id}
                      onClick={() => void remove(item)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Listing Modal */}
      <Modal
        open={editing !== null}
        title={editing === "new" ? "Add Number / Listing" : "Edit Listing"}
        onClose={() => setEditing(null)}
      >
        <form onSubmit={(e) => void saveForm(e)} className="space-y-3">
          <Field label="Section" required>
            <Select
              value={form.category}
              onChange={(e) => {
                const nextCat = e.target.value;
                const subs = getSubListForParent(nextCat);
                setForm((f) => ({
                  ...f,
                  category: nextCat,
                  serviceType: subs.some((s) => s.slug === f.serviceType)
                    ? f.serviceType
                    : (subs[0]?.slug ?? ""),
                }));
              }}
            >
              {allCategories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </Select>
          </Field>

          {!isGlobalCat(form.category) ? (
            <Field label="Town / Village" required>
              <Select
                value={form.townId}
                onChange={(e) => setForm((f) => ({ ...f, townId: e.target.value }))}
              >
                {towns.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name} ({t.nameMl})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Sub-Section">
            <Select
              value={form.serviceType}
              onChange={(e) => setForm((f) => ({ ...f, serviceType: e.target.value }))}
            >
              <option value="">— Select Sub-Section —</option>
              {getSubListForParent(form.category).map((sub) => (
                <option key={sub.slug} value={sub.slug}>
                  {sub.emoji} {sub.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Name" required>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </Field>

          <Field label="Phone Number" required>
            <Input
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              required
            />
          </Field>

          <Field label="Address / Place">
            <Input
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </Field>

          <Field label="Notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </Field>
          <Field label="Establishment Photo (optional)">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const compressed = await compressListingPhoto(file);
                      setForm((f) => ({ ...f, photoUrl: compressed }));
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : "Photo upload failed");
                    }
                  }}
                  className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-emerald-800 hover:file:bg-emerald-100"
                />
                {form.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, photoUrl: "" }))}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700"
                  >
                    Remove Photo
                  </button>
                ) : null}
              </div>
              {form.photoUrl ? (
                <img
                  src={form.photoUrl}
                  alt="Preview"
                  className="h-28 w-full rounded-xl border border-slate-200 object-cover"
                />
              ) : null}
            </div>
          </Field>
          <Field label="Route Map / Location Link (optional)">
            <div className="flex gap-2">
              <Input
                value={form.routeMap}
                onChange={(e) => setForm((f) => ({ ...f, routeMap: e.target.value }))}
                placeholder="Paste Google Maps link or place query"
              />
              <button
                type="button"
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                className="shrink-0 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                Search Map
              </button>
            </div>
          </Field>

          <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            <span>Approved &amp; Visible on Public Directory</span>
          </label>

          {formError ? <Alert kind="error">{formError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={saving}>
              {editing === "new" ? "Save Number" : "Update"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Main Section Add / Edit Modal */}
      <Modal
        open={secModalOpen}
        title={secMode === "add" ? "Add New Section" : "Edit Section"}
        onClose={() => setSecModalOpen(false)}
      >
        <form onSubmit={(e) => void submitSectionModal(e)} className="space-y-3">
          {secMode === "edit" ? (
            <Field label="Choose Section to Edit">
              <Select
                value={secTargetSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  const meta = getCategoryMeta(slug);
                  setSecTargetSlug(slug);
                  setSecName(meta?.name ?? slug);
                  setSecNameMl(meta?.malayalam ?? "");
                  setSecEmoji(meta?.emoji ?? "📌");
                }}
              >
                {allCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Section Name (English)" required>
            <Input
              placeholder="e.g. Travels, Agencies, Studios"
              value={secName}
              onChange={(e) => setSecName(e.target.value)}
              required
            />
          </Field>

          <Field label="Section Name (Malayalam)">
            <Input
              placeholder="ഉദാ: ട്രാവൽസ് / ഏജൻസികൾ"
              value={secNameMl}
              onChange={(e) => setSecNameMl(e.target.value)}
            />
          </Field>

          <Field label="Icon / Emoji">
            <Input
              value={secEmoji}
              onChange={(e) => setSecEmoji(e.target.value)}
              maxLength={8}
            />
          </Field>

          {secMode === "add" ? (
            <Field label="Scope">
              <Select
                value={secTownSpecific ? "town" : "global"}
                onChange={(e) => setSecTownSpecific(e.target.value === "town")}
              >
                <option value="town">📍 Town-specific (like Shops)</option>
                <option value="global">🌐 Common across all towns</option>
              </Select>
            </Field>
          ) : null}

          {secError ? <Alert kind="error">{secError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setSecModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={secSaving}>
              {secMode === "add" ? "Add Section" : "Save Section"}
            </Button>
              {secMode === "edit" ? (<Button type="button" variant="outline" loading={secSaving} onClick={() => void handleDeleteSectionOrSubSection("section")}>Remove</Button>) : null}
          </div>
        </form>
      </Modal>

      {/* Sub-Section Add / Edit Modal */}
      <Modal
        open={subModalOpen}
        title={subMode === "add" ? "Add Sub-Section" : "Edit Sub-Section"}
        onClose={() => setSubModalOpen(false)}
      >
        <form onSubmit={(e) => void submitSubSectionModal(e)} className="space-y-3">
          <Field label="Parent Section">
            <Select
              value={subParent}
              onChange={(e) => {
      const nextParent = e.target.value;
      setSubParent(nextParent);
      const list = getSectionSubOptions(nextParent);
      const first = list[0];
      if (first) {
        setSubName(first.name);
        setSubNameMl(first.malayalam ?? "");
        setSubEmoji(first.emoji ?? "📁");
      } else {
        setSubName("");
        setSubNameMl("");
        setSubEmoji("📁");
      }
    }}
            >
              {allCategories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </Select>
          </Field>

          {subMode === "edit" ? (
            <Field label="Choose Sub-Section to Edit">
              <Select
                value={subTargetSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setSubTargetSlug(slug);
                  const list = getSubListForParent(subParent);
                  const found = list.find((item) => item.slug === slug) ?? getFilteredSubsForSection(subParent).find((item) => item.slug === slug);
                  if (found) {
                    setSubName(found.name);
                    setSubNameMl(found.malayalam ?? "");
                    setSubEmoji(found.emoji ?? "📁");
                  }
                }}
              >
                {getSubListForParent(subParent).map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.emoji} {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Sub-Section Name (English)" required>
            <Input
              placeholder="e.g. Garments, Footwear, Tailoring"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              required
            />
          </Field>

          <Field label="Sub-Section Name (Malayalam)">
            <Input
              placeholder="ഉദാ: ഗാർമെന്റ്സ്"
              value={subNameMl}
              onChange={(e) => setSubNameMl(e.target.value)}
            />
          </Field>

          <Field label="Icon / Emoji">
            <Input
              value={subEmoji}
              onChange={(e) => setSubEmoji(e.target.value)}
              maxLength={8}
            />
          </Field>

          {subError ? <Alert kind="error">{subError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setSubModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={subSaving}>
              {subMode === "add" ? "Add Sub-Section" : "Save Sub-Section"}
            </Button>
              {subMode === "edit" ? (<Button type="button" variant="outline" loading={subSaving} onClick={() => void handleDeleteSectionOrSubSection("subsection")}>Remove</Button>) : null}
          </div>
        </form>
      </Modal>
      {/* Intro / Ad Launch Screen Modal */}
      <Modal
        open={splashModalOpen}
        title="App Open Info / Ad Screen (5s / 10s)"
        onClose={() => setSplashModalOpen(false)}
      >
        <form onSubmit={(e) => void saveSplashConfig(e)} className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <input
              type="checkbox"
              checked={splashEnabled}
              onChange={(e) => setSplashEnabled(e.target.checked)}
            />
            <span>Show screen when app opens</span>
          </label>

          <Field label="Duration (Seconds — Type any number 1 to 60, e.g. 2, 3, 5, 10)">
            <div className="space-y-2">
              <Input
                type="number"
                min={1}
                max={60}
                value={splashSeconds}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setSplashSeconds(Number.isFinite(n) ? n : 5);
                }}
              />
              <div className="flex flex-wrap gap-1.5">
                {[2, 3, 5, 10].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSplashSeconds(s)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                      splashSeconds === s
                        ? "bg-emerald-700 text-slate-900"
                        : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                    }`}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>
          </Field>

          <Field label="Heading / Title">
            <Input
              placeholder="Announcement or Ad title"
              value={splashTitle}
              onChange={(e) => setSplashTitle(e.target.value)}
            />
          </Field>

          <Field label="Information / Message">
            <Textarea
              rows={2}
              placeholder="Information to display when opening the app"
              value={splashMessage}
              onChange={(e) => setSplashMessage(e.target.value)}
            />
          </Field>

          <Field label="Add File from Computer (Image / Video)">
            <input
              type="file"
              accept="image/*,video/*"
              onChange={handleSplashFileSelect}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-slate-900 hover:file:bg-emerald-800"
            />
          </Field>

          {splashMediaUrl ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
              {splashMediaType === "video" ? (
                <video
                  src={splashMediaUrl}
                  controls
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={splashMediaUrl}
                  alt="Preview"
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              )}
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                onClick={() => {
                  const query = encodeURIComponent(`${form.name || ""} ${form.address || "Nandi Kerala"}`.trim());
                  window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noopener,noreferrer");
                }}
                  className="text-xs font-bold text-rose-700 hover:underline"
                >
                  Remove File
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setSplashModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={splashSaving}>
              Save Settings
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={transferModal !== null}
        title={
          transferModal
            ? `${transferModal.mode === "move" ? "Move" : "Copy"} "${transferModal.item.name}"`
            : "Move / Copy Listing"
        }
        onClose={() => setTransferModal(null)}
      >
        {transferModal ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const current = transferModal;
              setTransferModal(null);
              const subArg = current.targetSubCategory ? current.targetSubCategory : null;
              if (current.mode === "move") {
                void quickMove(current.item, current.targetCategory, current.targetTownId, subArg);
              } else {
                void quickCopy(current.item, current.targetCategory, subArg, current.targetTownId);
              }
            }}
            className="space-y-3"
          >
            <Field label="Action (Move = അവിടുന്ന് മാറ്റുക, Copy = പുതിയതായി പകർത്തുക)">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTransferModal((prev) => (prev ? { ...prev, mode: "copy" } : prev))}
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                    transferModal.mode === "copy"
                      ? "border-emerald-700 bg-emerald-700 text-slate-900"
                      : "border-slate-300 bg-white text-slate-800"
                  }`}
                >
                  📋 Copy (ഡ്യൂപ്ലിക്കേറ്റ്)
                </button>
                <button
                  type="button"
                  onClick={() => setTransferModal((prev) => (prev ? { ...prev, mode: "move" } : prev))}
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                    transferModal.mode === "move"
                      ? "border-sky-700 bg-sky-700 text-slate-900"
                      : "border-slate-300 bg-white text-slate-800"
                  }`}
                >
                  ↪️ Move (അങ്ങോട്ടേക്ക് മാറ്റുക)
                </button>
              </div>
            </Field>

            <Field label="Target Section">
              <Select
                value={transferModal.targetCategory}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  const subs = getSectionSubOptions(nextCat);
                  setTransferModal((prev) =>
                    prev ? { ...prev, targetCategory: nextCat, targetSubCategory: subs[0]?.slug ?? "" } : prev,
                  );
                }}
              >
                {allCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            {getSectionSubOptions(transferModal.targetCategory).length > 0 ? (
              <Field label="Target Sub-Section">
                <Select
                  value={transferModal.targetSubCategory}
                  onChange={(e) =>
                    setTransferModal((prev) => (prev ? { ...prev, targetSubCategory: e.target.value } : prev))
                  }
                >
                  <option value="">General / Default</option>
                  {getSectionSubOptions(transferModal.targetCategory).map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.emoji} {sub.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}

            {!isGlobalCat(transferModal.targetCategory) && towns.length > 0 ? (
              <Field label="Target Town">
                <Select
                  value={transferModal.targetTownId}
                  onChange={(e) =>
                    setTransferModal((prev) => (prev ? { ...prev, targetTownId: e.target.value } : prev))
                  }
                >
                  {towns.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      📍 {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
              <div className="font-bold text-slate-900">{transferModal.item.name}</div>
              <div>📞 {displayPhone(transferModal.item.phone) || transferModal.item.phone}</div>
              {transferModal.item.address ? <div>📍 {transferModal.item.address}</div> : null}
            </div>

            <div className="flex gap-2 pt-1">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setTransferModal(null)}>
                Cancel
              </Button>
              <Button type="submit" className="flex-1" loading={busyId === transferModal.item.id}>
                {transferModal.mode === "move" ? "Confirm Move" : "Confirm Copy"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}



