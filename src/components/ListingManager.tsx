"use client";

import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, EmptyState, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import { ClientApiError, apiFetch, clearAdminToken } from "@/lib/client";
import type { DirectoryListingDTO, TownDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

type SectionRecord = {
  id: number;
  slug: string;
  parentSlug: string | null;
  title: string;
  titleMl: string;
  emoji: string;
  isTownSpecific: boolean;
  sortOrder: number;
  isActive: boolean;
};

type ListingFormState = {
  townId: string;
  isGlobal: boolean;
  category: string;
  subCategory: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  isActive: boolean;
};

function normalizeLooseText(raw: string | null | undefined): string {
  return (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function slugKey(raw: string | null | undefined): string {
  const compact = normalizeLooseText(raw).replace(/[^a-z0-9\u0D00-\u0D7F]/g, "");
  if (!compact) return "";
  const latinOnly = compact.replace(/[^\x00-\x7F]/g, "");
  const base = latinOnly.length >= 3 ? latinOnly : compact;
  const singular = base.endsWith("ies")
    ? `${base.slice(0, -3)}y`
    : base.endsWith("es")
      ? base.slice(0, -2)
      : base.endsWith("s")
        ? base.slice(0, -1)
        : base;
  return singular.length >= 4 ? singular.slice(0, 4) : singular;
}

function slugMatches(a: string | null | undefined, b: string | null | undefined): boolean {
  const rawA = normalizeLooseText(a);
  const rawB = normalizeLooseText(b);
  if (!rawA || !rawB) return false;
  if (rawA === rawB || rawA.includes(rawB) || rawB.includes(rawA)) return true;

  const ka = slugKey(rawA);
  const kb = slugKey(rawB);
  if (!ka || !kb) return false;
  if (ka === kb) return true;

  const prefixLen = Math.min(3, ka.length, kb.length);
  return prefixLen >= 3 && ka.slice(0, prefixLen) === kb.slice(0, prefixLen);
}
const emptyListingForm = (defaultCategory: string, defaultTownId: string, isTownSpecific: boolean): ListingFormState => ({
  townId: isTownSpecific ? defaultTownId : "",
  isGlobal: !isTownSpecific,
  category: defaultCategory,
  subCategory: "",
  name: "",
  address: "",
  phone: "",
  notes: "",
  isActive: true,
});

export function ListingManager({
  onSessionExpired,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
}) {
  const [listings, setListings] = useState<DirectoryListingDTO[] | null>(null);
  const [towns, setTowns] = useState<TownDTO[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [selectedSubSection, setSelectedSubSection] = useState<string>("all");
  const [townFilter, setTownFilter] = useState<string>("all");
  const [pendingOnly, setPendingOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");

  // Listing Add/Edit modal
  const [editingListing, setEditingListing] = useState<DirectoryListingDTO | "new" | null>(null);
  const [form, setForm] = useState<ListingFormState>(emptyListingForm("shop", "", true));
  const [formError, setFormError] = useState<string | null>(null);
  const [savingListing, setSavingListing] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Main Section Add/Edit modal
  const [secModalOpen, setSecModalOpen] = useState<boolean>(false);
  const [secMode, setSecMode] = useState<"add" | "edit">("add");
  const [secEditingSlug, setSecEditingSlug] = useState<string>("");
  const [secTitleMl, setSecTitleMl] = useState<string>("");
  const [secTitleEn, setSecTitleEn] = useState<string>("");
  const [secEmoji, setSecEmoji] = useState<string>("📞");
  const [secIsTownSpecific, setSecIsTownSpecific] = useState<boolean>(false);
  const [secSaving, setSecSaving] = useState<boolean>(false);
  const [secError, setSecError] = useState<string | null>(null);

  // Sub-Section Add/Edit modal
  const [subModalOpen, setSubModalOpen] = useState<boolean>(false);
  const [subMode, setSubMode] = useState<"add" | "edit">("add");
  const [subParentSlug, setSubParentSlug] = useState<string>("shop");
  const [subEditingSlug, setSubEditingSlug] = useState<string>("");
  const [subTitleMl, setSubTitleMl] = useState<string>("");
  const [subTitleEn, setSubTitleEn] = useState<string>("");
  const [subEmoji, setSubEmoji] = useState<string>("•");
  const [subSaving, setSubSaving] = useState<boolean>(false);
  const [subError, setSubError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [listingRes, townRes, secRes] = await Promise.all([
        apiFetch<{ listings?: DirectoryListingDTO[] }>("/api/admin/listings"),
        apiFetch<{ towns?: TownDTO[] }>("/api/admin/towns"),
        fetch("/api/admin/sections", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { sections: [] })),
      ]);
      setListings(Array.isArray(listingRes?.listings) ? listingRes.listings : []);
      setTowns(Array.isArray(townRes?.towns) ? townRes.towns : []);
      setSections(Array.isArray(secRes?.sections) ? secRes.sections : []);
      setError(null);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setListings((prev) => prev ?? []);
      setError(err instanceof Error ? err.message : "Could not load directory data.");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const mainSections = useMemo(() => {
    const dbMains = sections.filter((s) => !s.parentSlug && s.isActive !== false);
    const seen = new Set(dbMains.map((s) => s.slug));
    const fallbackMains: SectionRecord[] = [
      { id: -1, slug: "vehicles", parentSlug: null, title: "Vehicles", titleMl: "വാഹനം", emoji: "🚗", isTownSpecific: true, sortOrder: 1, isActive: true },
      { id: -2, slug: "shop", parentSlug: null, title: "Shops", titleMl: "കടകൾ", emoji: "🛍️", isTownSpecific: true, sortOrder: 2, isActive: true },
      { id: -3, slug: "government", parentSlug: null, title: "Government Offices", titleMl: "സർക്കാർ ഓഫീസ്", emoji: "🏛️", isTownSpecific: false, sortOrder: 3, isActive: true },
      { id: -4, slug: "school", parentSlug: null, title: "Education", titleMl: "സ്കൂൾ / വിദ്യാഭ്യാസം", emoji: "🏫", isTownSpecific: false, sortOrder: 4, isActive: true },
      { id: -5, slug: "emergency", parentSlug: null, title: "Emergency Numbers", titleMl: "അത്യാഹിത നമ്പർ", emoji: "🚨", isTownSpecific: false, sortOrder: 5, isActive: true },
      { id: -6, slug: "hospital", parentSlug: null, title: "Hospitals", titleMl: "ആശുപത്രി", emoji: "🏥", isTownSpecific: false, sortOrder: 6, isActive: true },
      { id: -7, slug: "hotel", parentSlug: null, title: "Hotels", titleMl: "ഹോട്ടൽ", emoji: "🍽️", isTownSpecific: false, sortOrder: 7, isActive: true },
      { id: -8, slug: "service", parentSlug: null, title: "Services", titleMl: "സർവീസുകൾ", emoji: "🛠️", isTownSpecific: false, sortOrder: 8, isActive: true },
      { id: -9, slug: "representatives", parentSlug: null, title: "Public Representatives", titleMl: "ജനപ്രതിനിധികൾ", emoji: "🧑‍💼", isTownSpecific: false, sortOrder: 9, isActive: true },
      { id: -10, slug: "home_products", parentSlug: null, title: "Home Products", titleMl: "വീട്ടിലെ ഉൽപ്പന്നം", emoji: "🏡", isTownSpecific: false, sortOrder: 10, isActive: true },
      { id: -11, slug: "institutions_finance", parentSlug: null, title: "Banks & Institutions", titleMl: "ബാങ്ക് & പൊതുസ്ഥാപനങ്ങൾ", emoji: "🏦", isTownSpecific: false, sortOrder: 11, isActive: true },
      { id: -12, slug: "places_of_worship", parentSlug: null, title: "Places of Worship", titleMl: "ആരാധനാലയങ്ങൾ", emoji: "🕌", isTownSpecific: false, sortOrder: 12, isActive: true },
      { id: -13, slug: "entertainment", parentSlug: null, title: "Entertainment", titleMl: "വിനോദ കേന്ദ്രങ്ങൾ", emoji: "🎭", isTownSpecific: false, sortOrder: 13, isActive: true },
      { id: -14, slug: "palliative_care", parentSlug: null, title: "Palliative Care", titleMl: "പാലിയേറ്റീവ് കെയർ", emoji: "💚", isTownSpecific: false, sortOrder: 14, isActive: true },
    ].filter((f) => !seen.has(f.slug));
    return [...dbMains, ...fallbackMains];
  }, [sections]);

  const sectionMap = useMemo(() => {
    const map = new Map<string, SectionRecord>();
    for (const s of sections) map.set(s.slug, s);
    return map;
  }, [sections]);

  const subSectionsForSelected = useMemo(() => {
    if (selectedSection === "all") return [];
    const dbSubs = sections.filter(
      (sec) =>
        Boolean(sec.parentSlug) &&
        slugMatches(sec.parentSlug, selectedSection) &&
        sec.slug !== selectedSection &&
        sec.isActive !== false,
    );

    const isVehicleSelected = ["vehicles", "vehicle", "nattu-vandi", "nattu_vandi"].includes(
      String(selectedSection || "").toLowerCase(),
    );
    if (!isVehicleSelected) return dbSubs;

    const fallbackVehicles: SectionRecord[] = [
      { id: -101, slug: "auto", parentSlug: selectedSection, title: "Auto", titleMl: "ഓട്ടോ", emoji: "", isTownSpecific: true, sortOrder: 1, isActive: true },
      { id: -102, slug: "car", parentSlug: selectedSection, title: "Car", titleMl: "കാർ", emoji: "", isTownSpecific: true, sortOrder: 2, isActive: true },
      { id: -103, slug: "goods", parentSlug: selectedSection, title: "Goods Vehicle", titleMl: "ഗുഡ്സ് വെഹിക്കിൾ", emoji: "", isTownSpecific: true, sortOrder: 3, isActive: true },
      { id: -104, slug: "traveller", parentSlug: selectedSection, title: "Traveller", titleMl: "ട്രാവലർ", emoji: "", isTownSpecific: true, sortOrder: 4, isActive: true },
      { id: -105, slug: "bus", parentSlug: selectedSection, title: "Bus", titleMl: "ബസ്", emoji: "", isTownSpecific: true, sortOrder: 5, isActive: true },
    ];

    const map = new Map<string, SectionRecord>();
    for (const fv of fallbackVehicles) map.set(fv.slug.toLowerCase(), fv);
    for (const ds of dbSubs) map.set(ds.slug.toLowerCase(), ds);
    return Array.from(map.values());
  }, [sections, selectedSection]);

  const allItems = listings ?? [];
  const pendingCount = useMemo(() => allItems.filter((item) => !item.isActive).length, [allItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hasActiveFilter =
      selectedSection !== "all" ||
      selectedSubSection !== "all" ||
      townFilter !== "all" ||
      pendingOnly ||
      Boolean(q);

    return allItems.filter((item) => {
      if (!hasActiveFilter) {
        return !item.isActive;
      }
      if (selectedSection !== "all" && !slugMatches(item.category, selectedSection)) return false;
      if (selectedSubSection !== "all") {
        const noteTagMatch = (item.notes || "").match(/\[SUB:([^\]]+)\]/i);
        const noteSub = noteTagMatch ? noteTagMatch[1].trim() : "";
        const subVal = (item.serviceType || "").trim();
        const matchesService = Boolean(subVal) && slugMatches(subVal, selectedSubSection);
        const matchesNote = Boolean(noteSub) && slugMatches(noteSub, selectedSubSection);
        if (!matchesService && !matchesNote) return false;
      }
      if (townFilter === "common" && !item.isGlobal) {
        return false;
      }
      if (townFilter !== "all" && townFilter !== "common" && String(item.townId ?? "") !== townFilter) {
        return false;
      }
      if (pendingOnly && item.isActive) return false;
      if (q) {
        const hay = [item.name, item.phone, item.address, item.notes, item.townName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, selectedSection, selectedSubSection, townFilter, pendingOnly, search]);
  function openNewListing() {
    const catSlug = selectedSection !== "all" ? selectedSection : mainSections[0]?.slug || "shop";
    const secObj = sectionMap.get(catSlug);
    const isTownSpec = Boolean(secObj?.isTownSpecific);
    const defaultTown =
      townFilter !== "all" && townFilter !== "common"
        ? townFilter
        : towns[0]
          ? String(towns[0].id)
          : "";
    setForm({
      ...emptyListingForm(catSlug, defaultTown, isTownSpec),
      subCategory: selectedSubSection !== "all" ? selectedSubSection : "",
    });
    setFormError(null);
    setEditingListing("new");
  }

  function openEditListing(item: DirectoryListingDTO) {
    setForm({
      townId: item.townId ? String(item.townId) : "",
      isGlobal: Boolean(item.isGlobal),
      category: item.category,
      subCategory: item.serviceType || item.serviceType || "",
      name: item.name,
      address: item.address || "",
      phone: item.phone || "",
      notes: item.notes || "",
      isActive: Boolean(item.isActive),
    });
    setFormError(null);
    setEditingListing(item);
  }

  async function saveListing(e: FormEvent) {
    e.preventDefault();
    if (!editingListing) return;
    setSavingListing(true);
    setFormError(null);
    try {
      const payload = {
        category: form.category,
        serviceType: form.subCategory.trim() || null,
        isGlobal: form.isGlobal,
        townId: form.isGlobal ? null : form.townId ? Number(form.townId) : null,
        name: form.name.trim(),
        address: form.address.trim() || "Local",
        phone: form.phone.trim(),
        notes: form.notes.trim() || null,
        isActive: form.isActive,
      };
      if (editingListing === "new") {
        await apiFetch("/api/admin/listings", { method: "POST", json: payload });
        setNotice(`Added "${payload.name}".`);
      } else {
        await apiFetch(`/api/admin/listings/${editingListing.id}`, { method: "PATCH", json: payload });
        setNotice(`Updated "${payload.name}".`);
      }
      setEditingListing(null);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save number.");
    } finally {
      setSavingListing(false);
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
      setNotice(`Approved "${item.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve listing.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteListing(item: DirectoryListingDTO) {
    setBusyId(item.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, { method: "DELETE" });
      setNotice(`Deleted "${item.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete listing.");
    } finally {
      setBusyId(null);
    }
  }

  function openAddMainSection() {
    setSecMode("add");
    setSecEditingSlug("");
    setSecTitleMl("");
    setSecTitleEn("");
    setSecEmoji("📞");
    setSecIsTownSpecific(false);
    setSecError(null);
    setSecModalOpen(true);
  }

  function openEditMainSection() {
    const targetSlug = selectedSection !== "all" ? selectedSection : mainSections[0]?.slug;
    if (!targetSlug) return;
    const sec = sectionMap.get(targetSlug);
    setSecMode("edit");
    setSecEditingSlug(targetSlug);
    setSecTitleMl(sec?.titleMl || "");
    setSecTitleEn(sec?.title || "");
    setSecEmoji(sec?.emoji || "📞");
    setSecIsTownSpecific(Boolean(sec?.isTownSpecific));
    setSecError(null);
    setSecModalOpen(true);
  }

  async function saveMainSection(e: FormEvent) {
    e.preventDefault();
    if (!secTitleMl.trim() && !secTitleEn.trim()) {
      setSecError("Enter section name.");
      return;
    }
    setSecSaving(true);
    setSecError(null);
    try {
      const cleanEn = secTitleEn.trim() || secTitleMl.trim();
      const cleanMl = secTitleMl.trim() || secTitleEn.trim();
      if (secMode === "add") {
        await fetch("/api/admin/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanEn,
            titleMl: cleanMl,
            parentSlug: null,
            emoji: secEmoji.trim() || "📞",
            isTownSpecific: secIsTownSpecific,
          }),
        });
        setNotice(`Added section "${cleanMl}".`);
      } else {
        await fetch("/api/admin/sections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: secEditingSlug,
            title: cleanEn,
            titleMl: cleanMl,
            emoji: secEmoji.trim() || "📞",
            isTownSpecific: secIsTownSpecific,
          }),
        });
        setNotice(`Updated section "${cleanMl}".`);
      }
      setSecModalOpen(false);
      await loadAll();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not save section.");
    } finally {
      setSecSaving(false);
    }
  }

  async function deleteMainSection(slug: string) {
    if (!slug) return;
    setSecSaving(true);
    setSecError(null);
    try {
      await fetch(`/api/admin/sections?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
      if (selectedSection === slug) {
        setSelectedSection("all");
        setSelectedSubSection("all");
      }
      setSecModalOpen(false);
      setNotice(`Deleted section "${slug}".`);
      await loadAll();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not delete section.");
    } finally {
      setSecSaving(false);
    }
  }

  async function deleteSubSection(slug: string) {
    if (!slug) return;
    setSubSaving(true);
    setSubError(null);
    try {
      await fetch(`/api/admin/sections?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
      if (selectedSubSection === slug) {
        setSelectedSubSection("all");
      }
      setSubModalOpen(false);
      setNotice(`Deleted sub-section "${slug}".`);
      await loadAll();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Could not delete sub-section.");
    } finally {
      setSubSaving(false);
    }
  }

  function openAddSubSection() {
    const parent = selectedSection !== "all" ? selectedSection : mainSections[0]?.slug || "shop";
    setSubMode("add");
    setSubParentSlug(parent);
    setSubEditingSlug("");
    setSubTitleMl("");
    setSubTitleEn("");
    setSubEmoji("•");
    setSubError(null);
    setSubModalOpen(true);
  }

  function openEditSubSection(sub: SectionRecord) {
    setSubMode("edit");
    setSubParentSlug(sub.parentSlug || "shop");
    setSubEditingSlug(sub.slug);
    setSubTitleMl(sub.titleMl || "");
    setSubTitleEn(sub.title || "");
    setSubEmoji(sub.emoji || "•");
    setSubError(null);
    setSubModalOpen(true);
  }

  async function saveSubSection(e: FormEvent) {
    e.preventDefault();
    if (!subTitleMl.trim() && !subTitleEn.trim()) {
      setSubError("Enter sub-section name.");
      return;
    }
    setSubSaving(true);
    setSubError(null);
    try {
      const cleanEn = subTitleEn.trim() || subTitleMl.trim();
      const cleanMl = subTitleMl.trim() || subTitleEn.trim();
      if (subMode === "add") {
        await fetch("/api/admin/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanEn,
            titleMl: cleanMl,
            parentSlug: subParentSlug,
            emoji: subEmoji.trim() || "•",
            isTownSpecific: Boolean(sectionMap.get(subParentSlug)?.isTownSpecific),
          }),
        });
        setNotice(`Added sub-section "${cleanMl}".`);
      } else {
        const res = await fetch("/api/admin/sections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: subEditingSlug,
            title: cleanEn,
            titleMl: cleanMl,
            parentSlug: subParentSlug,
            emoji: subEmoji.trim() || "•",
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || "Could not update sub-section.");
        }
        setNotice(`Updated sub-section "${cleanMl}".`);
      }
      setSubModalOpen(false);
      await loadAll();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Could not save sub-section.");
    } finally {
      setSubSaving(false);
    }
  }

  if (listings === null) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-slate-600">
        <Spinner className="mr-2 h-4 w-4" />
        Loading directory sections & numbers...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert kind="warning">{error}</Alert> : null}
      {notice ? <Alert kind="info">{notice}</Alert> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={openNewListing}>
            + Add Number
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openAddMainSection}>
            + Add Section
          </Button>
          {selectedSection !== "all" ? (
            <>
              <Button type="button" size="sm" variant="outline" onClick={openEditMainSection}>
                Edit Section
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => void deleteMainSection(selectedSection)}
              >
                Delete Section
              </Button>
            </>
          ) : mainSections[0] ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedSection(mainSections[0].slug);
                setSelectedSubSection("all");
              }}
            >
              Manage Sections
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={openAddSubSection}>
            + Add Sub-Section
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setPendingOnly((v) => !v)}
          className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
            pendingOnly
              ? "border-amber-600 bg-amber-100 text-amber-950"
              : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
          }`}
        >
          Pending Approvals ({pendingCount})
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Select
          value={selectedSection}
          onChange={(e) => {
            setSelectedSection(e.target.value);
            setSelectedSubSection("all");
          }}
        >
          <option value="all">All Sections ({mainSections.length})</option>
          {mainSections.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.emoji ? `${s.emoji} ` : ""}
              {s.titleMl || s.title} ({s.isTownSpecific ? "Town" : "Common"})
            </option>
          ))}
        </Select>

        <Select value={townFilter} onChange={(e) => setTownFilter(e.target.value)}>
          <option value="all">All Towns & Common</option>
          <option value="common">Common (All Towns)</option>
          {towns.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.nameMl || t.name}
            </option>
          ))}
        </Select>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone, address..."
        />
      </div>

      {subSectionsForSelected.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700">
              Sub-Sections ({subSectionsForSelected.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubSection("all")}
              className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                selectedSubSection === "all"
                  ? "border-sky-600 bg-sky-100 text-sky-950"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              All Sub-Sections
            </button>
            {subSectionsForSelected.map((sub) => (
              <div key={sub.id} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1">
                <button
                  type="button"
                  onClick={() => setSelectedSubSection(sub.slug)}
                  className={`text-xs font-bold ${
                    selectedSubSection === sub.slug ? "text-emerald-700 underline" : "text-slate-800"
                  }`}
                >
                  {sub.emoji ? `${sub.emoji} ` : ""}
                  {sub.titleMl || sub.title}
                </button>
                <button
                  type="button"
                  onClick={() => openEditSubSection(sub)}
                  className="ml-1 text-[10px] font-bold text-sky-700 hover:underline"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void deleteSubSection(sub.slug)}
                  className="ml-1 text-[10px] font-bold text-rose-700 hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {filteredItems.length === 0 ? (
        <EmptyState
          emoji="📞"
          title="No numbers found"
          text="Add a new number or adjust section/town/search filters."
        />
      ) : (
        <ul className="space-y-2">
          {filteredItems.map((item) => {
            const sec = sectionMap.get(item.category);
            return (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900 ring-1 ring-sky-200">
                      {sec ? `${sec.emoji ? `${sec.emoji} ` : ""}${sec.titleMl || sec.title}` : item.category}
                    </span>
                    {item.serviceType || item.serviceType ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-amber-200">
                        {item.serviceType || item.serviceType}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {item.isGlobal ? "Common" : item.townName || "Town"}
                    </span>
                    {!item.isActive ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                        Pending Approval
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-extrabold text-slate-900">{item.name}</p>
                  <p className="text-xs font-black tabular-nums text-slate-900">{displayPhone(item.phone)}</p>
                  {item.address ? <p className="text-xs text-slate-600">{item.address}</p> : null}
                  {item.notes ? <p className="text-xs text-blue-800">{item.notes}</p> : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {!item.isActive ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void approveListing(item)}
                      loading={busyId === item.id}
                    >
                      Approve
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" variant="outline" onClick={() => openEditListing(item)}>
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => void deleteListing(item)}
                    loading={busyId === item.id}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Listing Modal */}
      <Modal
        open={editingListing !== null}
        title={editingListing === "new" ? "Add Phone Number" : "Edit Phone Number"}
        onClose={() => setEditingListing(null)}
      >
        <form onSubmit={saveListing} className="space-y-3">
          {formError ? <Alert kind="warning">{formError}</Alert> : null}

          <Field label="Section">
            <Select
              value={form.category}
              onChange={(e) => {
                const nextCat = e.target.value;
                const nextSec = sectionMap.get(nextCat);
                const townSpec = Boolean(nextSec?.isTownSpecific);
                setForm((prev) => ({
                  ...prev,
                  category: nextCat,
                  subCategory: "",
                  isGlobal: !townSpec,
                  townId: townSpec ? prev.townId || (towns[0] ? String(towns[0].id) : "") : "",
                }));
              }}
            >
              {mainSections.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.titleMl || s.title} ({s.isTownSpecific ? "Town" : "Common"})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Move to Sub-Section (Optional)">
            {(() => {
              const sectionSubs = sections.filter(
                (s) => s.parentSlug === form.category && s.slug !== form.category,
              );
              const hasCurrentInList =
                !form.subCategory || sectionSubs.some((s) => slugMatches(s.slug, form.subCategory));
              return (
                <Select
                  value={form.subCategory}
                  onChange={(e) => setForm((prev) => ({ ...prev, subCategory: e.target.value }))}
                >
                  <option value="">None (Main Section)</option>
                  {!hasCurrentInList ? (
                    <option value={form.subCategory}>{form.subCategory} (Current)</option>
                  ) : null}
                  {sectionSubs.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.emoji ? `${sub.emoji} ` : ""}
                      {sub.titleMl || sub.title}
                    </option>
                  ))}
                </Select>
              );
            })()}
          </Field>

          {!form.isGlobal ? (
            <Field label="Town / Village">
              <Select
                value={form.townId}
                onChange={(e) => setForm((prev) => ({ ...prev, townId: e.target.value }))}
              >
                {towns.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.nameMl || t.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Name">
            <Input
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              required
            />
          </Field>

          <Field label="Phone Number">
            <Input
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              required
            />
          </Field>

          <Field label="Address / Place">
            <Input
              value={form.address}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
            />
          </Field>

          <Field label="Notes (Optional)">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              rows={2}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingListing(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingListing}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      {/* Main Section Modal */}
      <Modal
        open={secModalOpen}
        title={secMode === "add" ? "Add Main Section" : "Edit Main Section"}
        onClose={() => setSecModalOpen(false)}
      >
        <form onSubmit={saveMainSection} className="space-y-3">
          {secError ? <Alert kind="warning">{secError}</Alert> : null}
          <Field label="Malayalam Name">
            <Input value={secTitleMl} onChange={(e) => setSecTitleMl(e.target.value)} required />
          </Field>
          <Field label="English Name">
            <Input value={secTitleEn} onChange={(e) => setSecTitleEn(e.target.value)} />
          </Field>
          <Field label="Emoji / Icon">
            <Input value={secEmoji} onChange={(e) => setSecEmoji(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={secIsTownSpecific}
              onChange={(e) => setSecIsTownSpecific(e.target.checked)}
            />
            Town-specific section (otherwise Common across all towns)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSecModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={secSaving}>
              Save Section
            </Button>
          </div>
        </form>
      </Modal>

      {/* Sub-Section Modal */}
      <Modal
        open={subModalOpen}
        title={subMode === "add" ? "Add Sub-Section" : "Edit Sub-Section"}
        onClose={() => setSubModalOpen(false)}
      >
        <form onSubmit={saveSubSection} className="space-y-3">
          {subError ? <Alert kind="warning">{subError}</Alert> : null}
          {subMode === "add" ? (
            <Field label="Parent Section">
              <Select value={subParentSlug} onChange={(e) => setSubParentSlug(e.target.value)}>
                {mainSections.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.titleMl || s.title}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Sub-Section Malayalam Name">
            <Input value={subTitleMl} onChange={(e) => setSubTitleMl(e.target.value)} required />
          </Field>
          <Field label="Sub-Section English Name">
            <Input value={subTitleEn} onChange={(e) => setSubTitleEn(e.target.value)} />
          </Field>
          <Field label="Emoji / Icon">
            <Input value={subEmoji} onChange={(e) => setSubEmoji(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSubModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={subSaving}>
              Save Sub-Section
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}




