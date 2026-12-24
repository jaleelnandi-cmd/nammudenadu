"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { AppShell, Input } from "@/components/ui";
import { CATEGORIES } from "@/lib/categories";
import {
  DIRECTORY_SECTIONS,
  getSubCategoriesForCategory,
  type SubCategoryMeta,
} from "@/lib/directory";

type TownItem = {
  id: number;
  name: string;
  slug: string;
  isGlobal?: boolean;
};

type CustomSectionItem = {
  slug: string;
  name: string;
  malayalam?: string;
  emoji?: string;
  parentSlug?: string | null;
};

type DbSectionRow = {
  id?: number;
  slug: string;
  title: string;
  titleMl?: string | null;
  emoji?: string | null;
  parentSlug?: string | null;
  isTownSpecific?: boolean | null;
  isActive?: boolean | null;
};

type SectionOverride = {
  name?: string;
  malayalam?: string;
  emoji?: string;
};

const CUSTOM_SECTIONS_KEY = "nv_custom_sections_v1";
const HIDDEN_SECTIONS_KEY = "nv_hidden_sections_v1";
const SECTION_OVERRIDES_KEY = "nv_section_overrides_v1";

function readLocalCustomSections(): CustomSectionItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readLocalHiddenSlugs(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HIDDEN_SECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readLocalOverrides(): Record<string, SectionOverride> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SECTION_OVERRIDES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function AddNumberInner() {
  const searchParams = useSearchParams();
  const initialType = (searchParams.get("type") === "vehicle" || searchParams.get("section") === "vehicles" || searchParams.get("section") === "nattu-vandi") ? "vehicle" : "directory";
  const initialSection = searchParams.get("section") || "shops";
  const initialSub = searchParams.get("sub") || "";
  const initialCategory = searchParams.get("category") || "auto";
  const initialTown = searchParams.get("town") || "";

  const [entryMode, setEntryMode] = useState<"directory" | "vehicle">(initialType);
  const [sectionSlug, setSectionSlug] = useState<string>(initialSection);
  const [subCategory, setSubCategory] = useState<string>(initialSub);

  const [towns, setTowns] = useState<TownItem[]>([]);
  const [townId, setTownId] = useState<string>("");
  const [isGlobal, setIsGlobal] = useState<boolean>(false);

  const [customSections, setCustomSections] = useState<CustomSectionItem[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, SectionOverride>>({});
  const [dbSections, setDbSections] = useState<DbSectionRow[]>([]);

  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [vehicleCategory, setVehicleCategory] = useState<string>(initialCategory);
  const [vehicleNumber, setVehicleNumber] = useState<string>("KL 56 ");
  const [vehicleNotes, setVehicleNotes] = useState<string>("Day & night service");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setCustomSections(readLocalCustomSections());
    setHiddenSlugs(readLocalHiddenSlugs());
    setOverrides(readLocalOverrides());

    fetch("/api/admin/sections", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.sections)) {
          setDbSections(d.sections.filter((s: DbSectionRow) => s.isActive !== false));
        }
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/towns", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        const list: TownItem[] = Array.isArray(d.towns)
          ? d.towns
          : Array.isArray(d)
            ? d
            : [];
        setTowns(list);
          if (initialTown) {
            const normTown = initialTown.trim().toLowerCase();
            const normSlug = normTown.replace(/\s+/g, "-");
            const matched = list.find(
              (t) =>
                (t as TownItem & { slug?: string }).slug?.toLowerCase() === normTown ||
                (t as TownItem & { slug?: string }).slug?.toLowerCase() === normSlug ||
                t.name?.trim().toLowerCase() === normTown ||
                String(t.id) === initialTown.trim(),
            );
            if (matched) {
              setTownId(String(matched.id));
              return;
            }
          }
          if (list.length > 0) {
            setTownId((prev) => prev || String(list[0].id));
          }
        })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [initialTown]);

  const mergedSections = useMemo(() => {

  
      const EXCLUDED_MAIN_SLUGS = new Set(["school","bakery","garments","hardware","stationery","supermarket","medical","hair_salon_beauty_parlor","flour_mill","fish_meat_chicken","other_shop","workshop","places_of_worship","places-of-worship"]);
    const map = new Map<
      string,
      {
        slug: string;
        title: string;
        malayalam: string;
        emoji: string;
        categories: string[];
      }
    >();

    for (const s of DIRECTORY_SECTIONS) {
      if (hiddenSlugs.includes(s.slug)) continue; if (EXCLUDED_MAIN_SLUGS.has(s.slug)) continue;
      const ov = overrides[s.slug];
      map.set(s.slug, {
        slug: s.slug,
        title: ov?.name || s.title,
        malayalam: ov?.malayalam ?? s.malayalam,
        emoji: ov?.emoji || s.emoji,
        categories: s.categories,
      });
    }

    for (const row of dbSections) {
      if (row.parentSlug) continue;
      if (hiddenSlugs.includes(row.slug)) continue; if (EXCLUDED_MAIN_SLUGS.has(row.slug)) continue;
      const ov = overrides[row.slug];
      const existing = map.get(row.slug);
      map.set(row.slug, {
        slug: row.slug,
        title: ov?.name || row.title || existing?.title || row.slug,
        malayalam: ov?.malayalam ?? row.titleMl ?? existing?.malayalam ?? row.title ?? row.slug,
        emoji: "",
        categories: existing?.categories?.length ? existing.categories : [row.slug],
      });
    }

    for (const c of customSections) {
      if (c.parentSlug) continue;
      if (hiddenSlugs.includes(c.slug)) continue; if (EXCLUDED_MAIN_SLUGS.has(c.slug)) continue;
      if (map.has(c.slug)) continue;
      const ov = overrides[c.slug];
      map.set(c.slug, {
        slug: c.slug,
        title: ov?.name || c.name,
        malayalam: ov?.malayalam ?? c.malayalam ?? c.name,
        emoji: "",
        categories: [c.slug],
      });
    }

        const seenLabels = new Set<string>();
    const uniqueSections = [];
    for (const item of map.values()) {
      const key = `${(item.malayalam || "").trim().toLowerCase()}|${(item.title || "").trim().toLowerCase()}`;
      if (seenLabels.has(key)) continue;
      seenLabels.add(key);
      uniqueSections.push(item);
    }
    return uniqueSections;
  }, [customSections, dbSections, hiddenSlugs, overrides]);

  const activeSection = useMemo(() => {
    return (
      mergedSections.find((s) => s.slug === sectionSlug) ??
      mergedSections[0] ?? {
        slug: sectionSlug || "shops",
        title: sectionSlug || "Shops",
        malayalam: sectionSlug || "????",
        emoji: "",
        categories: [sectionSlug || "shop"],
      }
    );
  }, [mergedSections, sectionSlug]);

  const resolvedCategory = useMemo(() => {
    const secSlug = activeSection?.slug || sectionSlug || "shops";
    if (secSlug === "shops") return "shop";
    if (secSlug === "services") return "service";
    if (secSlug === "hotels") return "hotel";
    if (secSlug === "hospitals") return "hospital";
    return activeSection?.categories?.[0] || secSlug;
  }, [activeSection, sectionSlug]);

  const [cmsSubSections, setCmsSubSections] = useState<
    Array<{
      slug: string;
      parentSlug: string;
      title?: string;
      titleMl?: string;
      emoji?: string;
      badgeClass?: string;
    }>
  >([]);

  useEffect(() => {
    let active = true;
    const targetSec = encodeURIComponent(activeSection?.slug || sectionSlug || "service");
    const townParam = townId ? `&townId=${encodeURIComponent(String(townId))}` : "";
    fetch(`/api/cms-sections?section=${targetSec}${townParam}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.ok && Array.isArray(data.subSections)) {
          setCmsSubSections(data.subSections);
        } else {
          setCmsSubSections([]);
        }
      })
      .catch(() => {
        if (active) setCmsSubSections([]);
      });
    return () => {
      active = false;
    };
  }, [activeSection?.slug, sectionSlug, townId]);

  const availableSubs: SubCategoryMeta[] = useMemo(() => {
    const dbBySlug = new Map<string, DbSectionRow>();
    for (const d of dbSections) {
      if (d?.slug && d.isActive !== false) {
        dbBySlug.set(d.slug, d);
      }
    }
    const customBySlug = new Map<string, CustomSectionItem>();
    for (const c of customSections) {
      if (c?.slug) {
        customBySlug.set(c.slug, c);
      }
    }

    const map = new Map<string, SubCategoryMeta>();
    const libSubs = getSubCategoriesForCategory(resolvedCategory, dbSections as never) || [];

    for (const item of libSubs) {
      if (hiddenSlugs.includes(item.slug)) continue;
      if (resolvedCategory === "shop" && (item.slug === "school" || /school|à´µà´¿à´¦àµà´¯à´¾à´²à´¯à´‚/i.test(`${item.slug} ${item.name} ${item.malayalam}`))) continue;
      const ov = overrides[item.slug];
      const dbRow = dbBySlug.get(item.slug);
      const customRow = customBySlug.get(item.slug);
      map.set(item.slug, {
        ...item,
        name: ov?.name || dbRow?.title || customRow?.name || item.name,
        malayalam: ov?.malayalam ?? dbRow?.titleMl ?? customRow?.malayalam ?? item.malayalam,
        emoji: ov?.emoji || dbRow?.emoji || customRow?.emoji || item.emoji,
      });
    }

    // Keep default/lib sub-sections and merge CMS sub-sections
    for (const s of cmsSubSections) {
      if (!s?.slug || hiddenSlugs.includes(s.slug)) continue;
      const isSchoolItem = s.slug === "school" || s.slug === "schools" || /\bschool\b|à´µà´¿à´¦àµà´¯à´¾à´²à´¯à´‚/i.test(`${s.slug} ${s.title ?? ""} ${s.titleMl ?? ""}`); if (resolvedCategory === "shop" && isSchoolItem) continue;
      const ov = overrides[s.slug];
      const dbRow = dbBySlug.get(s.slug);
      const customRow = customBySlug.get(s.slug);
      const existing = map.get(s.slug);
      map.set(s.slug, {
        slug: s.slug,
        parentCategory: resolvedCategory,
        name: ov?.name ?? dbRow?.title ?? customRow?.name ?? s.title ?? existing?.name ?? s.slug,
        malayalam: ov?.malayalam ?? dbRow?.titleMl ?? customRow?.malayalam ?? s.titleMl ?? existing?.malayalam ?? s.title ?? s.slug,
        emoji: "",
        badgeClass: s.badgeClass || existing?.badgeClass || "bg-emerald-100 text-emerald-800 ring-emerald-200",
      });
    }

    for (const c of customSections) {
      if (!c?.slug || hiddenSlugs.includes(c.slug) || map.has(c.slug)) continue;
      const isCustomSchool = c.slug === "school" || c.slug === "schools" || /\bschool\b|à´µà´¿à´¦àµà´¯à´¾à´²à´¯à´‚/i.test(`${c.slug} ${c.name ?? ""} ${c.malayalam ?? ""}`); if (resolvedCategory === "shop" && isCustomSchool) continue;
      const matchesParent =
        (c.parentSlug === "shop" && resolvedCategory === "shop") ||
        c.parentSlug === activeSection?.slug ||
        c.parentSlug === resolvedCategory;
      if (!matchesParent) continue;
      const ov = overrides[c.slug];
      map.set(c.slug, {
        slug: c.slug,
        name: ov?.name || c.name,
        malayalam: ov?.malayalam ?? c.malayalam ?? c.name,
        emoji: "",
        parentCategory: resolvedCategory,
        badgeClass: "bg-slate-100 text-slate-700",
      });
    }

        const seenLabels = new Set<string>();
    const uniqueSections = [];
    for (const item of map.values()) {
      const key = `${(item.malayalam || "").trim().toLowerCase()}|${(item.name || "").trim().toLowerCase()}`;
      if (seenLabels.has(key)) continue;
      seenLabels.add(key);
      uniqueSections.push(item);
    }
    return uniqueSections;
  }, [cmsSubSections, resolvedCategory, dbSections, customSections, hiddenSlugs, overrides]);

  const effectiveSubCategory = useMemo(() => {
    if (availableSubs.length === 0) return "";
    if (subCategory && availableSubs.some((x) => x.slug === subCategory)) {
      return subCategory;
    }
    if (initialSub && availableSubs.some((x) => x.slug === initialSub)) {
      return initialSub;
    }
    return availableSubs[0].slug;
  }, [availableSubs, subCategory, initialSub]);

  useEffect(() => {
    setSubCategory((prev) => (prev === effectiveSubCategory ? prev : effectiveSubCategory));
  }, [effectiveSubCategory]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!name.trim() || !phone.trim()) {
      setErrorMsg("à´†à´µà´¶àµà´¯à´®à´¾à´¯ à´µà´¿à´µà´°à´™àµà´™àµ¾ à´ªàµ‚àµ¼à´£àµà´£à´®à´¾à´•àµà´•àµà´•.");
      return;
    }

    setSubmitting(true);
    try {
      if (entryMode === "vehicle") {
        const vNotes = [
          vehicleCategory ? `[SUB:${vehicleCategory}]` : "",
          vehicleNotes.trim() || "Available",
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const res = await fetch("/api/directory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            category: vehicleCategory || "vehicle",
            subCategory: vehicleCategory || null,
            serviceType: vehicleCategory || null,
            address: vehicleNumber.trim() || "KL 56 ",
            notes: vNotes || undefined,
            townId: townId && !Number.isNaN(Number(townId)) ? Number(townId) : null,
            isGlobal: false,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || data?.message || "à´µà´¿à´µà´°à´™àµà´™àµ¾ à´šàµ‡àµ¼à´•àµà´•à´¾àµ» à´•à´´à´¿à´žàµà´žà´¿à´²àµà´².");
        }
        setSuccessMsg("à´µà´¿à´µà´°à´™àµà´™àµ¾ à´µà´¿à´œà´¯à´•à´°à´®à´¾à´¯à´¿ à´¸à´®àµ¼à´ªàµà´ªà´¿à´šàµà´šàµ! (Admin approval pending)");
      } else {
        const chosenSub = subCategory || effectiveSubCategory || null;
        const finalNotes = [
          chosenSub ? `[SUB:${chosenSub}]` : "",
          notes.trim(),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const res = await fetch("/api/directory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            category: resolvedCategory,
            subCategory: chosenSub,
            serviceType: chosenSub,
            address: address.trim() || "Nandi Bazar",
            notes: finalNotes || undefined,
            townId: isGlobal
              ? null
              : townId && !Number.isNaN(Number(townId))
                ? Number(townId)
                : null,
            isGlobal,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || data?.message || "à´µà´¿à´µà´°à´™àµà´™àµ¾ à´šàµ‡àµ¼à´•àµà´•à´¾àµ» à´•à´´à´¿à´žàµà´žà´¿à´²àµà´².");
        }
        setSuccessMsg("à´µà´¿à´µà´°à´™àµà´™àµ¾ à´µà´¿à´œà´¯à´•à´°à´®à´¾à´¯à´¿ à´¸à´®àµ¼à´ªàµà´ªà´¿à´šàµà´šàµ! (Admin approval pending)");
      }

      setName("");
      setPhone("");
      setAddress("");
      setNotes("");
      setVehicleNumber("KL 56 ");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "à´ªà´¿à´¶à´•àµ à´¸à´‚à´­à´µà´¿à´šàµà´šàµ.");
    } finally {
      setSubmitting(false);
    }
  }

  const backHref =
    entryMode === "vehicle"
      ? `/category/${encodeURIComponent(vehicleCategory)}`
      : `/directory/${encodeURIComponent(activeSection?.slug || sectionSlug || "shops")}`;

  return (
    <AppShell
      title="à´¨à´®àµà´ªàµ¼ à´šàµ‡àµ¼à´•àµà´•àµà´• (Add Number)"
      subtitle="à´¨à´®àµà´ªàµ¼ à´šàµ‡àµ¼à´•àµà´•àµà´• (Add Number)"
      back={backHref}
    >
      <div className="mx-auto max-w-xl space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setEntryMode("directory")}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              entryMode === "vehicle" ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >à´ªàµŠà´¤àµ à´¨à´®àµà´ªàµ¼ / à´¸àµà´¥à´¾à´ªà´¨à´‚</button>
          <button
            type="button"
            onClick={() => setEntryMode("directory")}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              entryMode === "vehicle"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >à´µà´¾à´¹à´¨à´‚ / à´¨à´¾à´Ÿàµà´Ÿàµà´µà´£àµà´Ÿà´¿</button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          {errorMsg ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
              {errorMsg}
            </div>
          ) : null}

          {successMsg ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
              {successMsg}
            </div>
          ) : null}

          {entryMode === "vehicle" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´µà´¿à´­à´¾à´—à´‚ (Section)</label>
                <select
                  value={activeSection?.slug || sectionSlug}
                  onChange={(e) => {
                    const nextSec = e.target.value;
                    setSectionSlug(nextSec);
                    setSubCategory("");
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {mergedSections.map((sec) => (
                    <option key={sec.slug} value={sec.slug}>
                      {sec.malayalam} ({sec.title})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´‰à´ªà´µà´¿à´­à´¾à´—à´‚ (Sub-Section)</label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- à´‰à´ªà´µà´¿à´­à´¾à´—à´‚ à´¤à´¿à´°à´žàµà´žàµ†à´Ÿàµà´•àµà´•àµà´• --</option>
                  {availableSubs.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.malayalam} ({sub.name})
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´µà´¾à´¹à´¨ à´¤à´°à´‚ (Vehicle Type)</label>
                <select
                  value={vehicleCategory}
                  onChange={(e) => setVehicleCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.name} ({cat.malayalam})
                    </option>
                  ))}
                {availableSubs.filter((s) => !["auto","goods","traveler","bus","car"].includes(s.slug)).map((s) => (<option key={s.slug} value={s.slug}>{s.malayalam || s.name} ({s.name})</option>))}{availableSubs
  .filter((s) => {
    const slug = (s.slug || "").toLowerCase();
    const isDefaultVehicle = ["auto", "goods", "traveler", "traveller", "bus", "car", "taxi"].includes(slug);
    const matchesVehicle =
      s.parentCategory === "vehicle" ||
      s.parentCategory === "vehicles" ||
      ["other-heavy", "other-heavy-vehicles", "driving-school", "driving-schools"].some((k) => slug.includes(k));
    return !isDefaultVehicle && matchesVehicle;
  })
  .map((s) => (
    <option key={s.slug} value={s.slug}>
      {s.malayalam || s.name} ({s.name})
    </option>
  ))}
</select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´µà´¾à´¹à´¨ à´¨à´®àµà´ªàµ¼ (Vehicle Reg. No.)</label>
                <Input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="KL 56 A 1234"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´¸àµ¼à´µàµ€à´¸àµ à´µà´¿à´µà´°à´™àµà´™àµ¾ (Service Details)</label>
                <Input
                  value={vehicleNotes}
                  onChange={(e) => setVehicleNotes(e.target.value)}
                  placeholder="Day & night service, route details..."
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {entryMode === "vehicle" ? "à´¡àµà´°àµˆà´µàµ¼ / à´‰à´Ÿà´®à´¯àµà´Ÿàµ† à´ªàµ‡à´°àµ *" : "à´¸àµà´¥à´¾à´ªà´¨à´¤àµà´¤à´¿à´¨àµà´±àµ† / à´µàµà´¯à´•àµà´¤à´¿à´¯àµà´Ÿàµ† à´ªàµ‡à´°àµ *"}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={entryMode === "vehicle" ? "à´¡àµà´°àµˆà´µàµ¼ / à´‰à´Ÿà´®à´¯àµà´Ÿàµ† à´ªàµ‡à´°àµ *" : "à´¸àµà´¥à´¾à´ªà´¨à´¤àµà´¤à´¿à´¨àµà´±àµ† / à´µàµà´¯à´•àµà´¤à´¿à´¯àµà´Ÿàµ† à´ªàµ‡à´°àµ *"}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">à´«àµ‹àµº à´¨à´®àµà´ªàµ¼ *</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98460 00000"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">à´ªàµà´°à´¦àµ‡à´¶à´‚ / à´Ÿàµ—àµº (Town)</label>
            <select
              value={townId}
              onChange={(e) => setTownId(e.target.value)}
              disabled={isGlobal}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 disabled:bg-slate-100"
            >
              {towns.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {entryMode === "vehicle" ? (
            <>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => setIsGlobal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                />à´Žà´²àµà´²à´¾ à´ªàµà´°à´¦àµ‡à´¶à´™àµà´™àµ¾à´•àµà´•àµà´‚ à´¬à´¾à´§à´•à´‚ (All Towns / Global)</label>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´µà´¿à´²à´¾à´¸à´‚ (Address)</label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="à´¸àµà´¥à´²à´‚ / à´²à´¾àµ»à´¡àµâ€Œà´®à´¾àµ¼à´•àµà´•àµ"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">à´•àµà´±à´¿à´ªàµà´ªàµà´•àµ¾ (Notes)</label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="à´¸àµà´¥à´²à´‚ / à´²à´¾àµ»à´¡àµâ€Œà´®à´¾àµ¼à´•àµà´•àµ"
                />
              </div>
            </>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? "à´¸à´®àµ¼à´ªàµà´ªà´¿à´•àµà´•àµà´¨àµà´¨àµ..." : "à´¸à´®àµ¼à´ªàµà´ªà´¿à´•àµà´•àµà´• (Submit)"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}

export default function AddNumberPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm font-bold text-slate-600">à´²àµ‹à´¡àµ à´šàµ†à´¯àµà´¯àµà´¨àµà´¨àµ...</div>
      }
    >
      <AddNumberInner />
    </Suspense>
  );
}




