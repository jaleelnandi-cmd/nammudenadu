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
  const [suggestedSection, setSuggestedSection] = useState<string>("");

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
    const MAIN_SLUGS = new Set([
      "shop", "shops",
      "vehicles", "vehicle", "nattu-vandi", "nattu_vandi",
      "service", "services",
      "emergency",
      "hospital", "hospitals",
      "government",
      "school", "schools",
      "hotel", "hotels",
      "palliative-care", "palliative_care",
      "places-of-worship", "places_of_worship",
      "homemade-products", "homemade_products",
      "community-group", "community_group",
      "public-representatives", "public_representatives",
      "institutions-banks-finance", "institutions_banks_finance",
      "art-sports-entertainment", "art_sports_entertainment",
    ]);
    const SUB_LIKE_SLUGS = new Set([
      "bakery", "garments", "hardware", "stationery", "supermarket",
      "medical", "hair_salon_beauty_parlor", "flour_mill", "fish_meat_chicken",
      "other_shop", "workshop", "madrasa", "private_hospital", "govt_hospital",
      "pharmacy", "lab", "generic_medicine", "other_heavy", "other-heavy",
      "driving-school", "driving_schools", "computer_printer", "restaurants",
      "financial_services", "college", "tuition", "anganwadi", "nursery",
    ]);
    const map = new Map<string, DbSectionRow>();
    const normSlug = (raw: string) => {
      const k = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
      if (k === "shops") return "shop";
      if (k === "services") return "service";
      if (k === "hospitals") return "hospital";
      if (k === "schools") return "school";
      if (k === "hotels") return "hotel";
      if (k === "vehicle" || k === "nattu-vandi") return "vehicles";
      return k;
    };
    for (const row of dbSections) {
      if (!row?.slug || row.parentSlug) continue;
      const rawSlug = String(row.slug).trim().toLowerCase();
      if (hiddenSlugs.includes(rawSlug)) continue;
      if (SUB_LIKE_SLUGS.has(rawSlug)) continue;
      const key = normSlug(rawSlug);
      if (!MAIN_SLUGS.has(key) && !MAIN_SLUGS.has(rawSlug)) continue;
      const ov = overrides[row.slug];
      const existing = map.get(key);
      if (!existing || key === rawSlug) {
        map.set(key, {
          ...row,
          title: ov?.name || row.title,
          titleMl: ov?.malayalam ?? row.titleMl,
          emoji: ov?.emoji || row.emoji,
        });
      }
    }
    const seenTitles = new Set<string>();
    const out: DbSectionRow[] = [];
    for (const item of map.values()) {
      const tKey = String(item.titleMl || item.title || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (tKey && seenTitles.has(tKey)) continue;
      if (tKey) seenTitles.add(tKey);
      out.push(item);
    }
    return out;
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
    return (activeSection as { categories?: string[] } | undefined)?.categories?.[0] || secSlug;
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
    // skipped local customSections in favor of unified DB/CMS

    const map = new Map<string, SubCategoryMeta>();
    const libSubs = getSubCategoriesForCategory(resolvedCategory, dbSections as never) || [];

    for (const item of libSubs) {
      if (hiddenSlugs.includes(item.slug)) continue;
      if (resolvedCategory === "shop" && (item.slug === "school" || /school|വിദ്യാലയം/i.test(`${item.slug} ${item.name} ${item.malayalam}`))) continue;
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

    // kept libSubs merged with cmsSubSections (strictly scoped to resolvedCategory)
    const isVehicleCtx = ["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"].includes(String(resolvedCategory || "").toLowerCase());
    for (const s of cmsSubSections) {
      const cmsParent = String(s?.parentSlug || "").toLowerCase();
      const parentMatches = cmsParent
        ? (cmsParent === String(resolvedCategory || "").toLowerCase() || (isVehicleCtx && ["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"].includes(cmsParent)))
        : isVehicleCtx;
      if (!parentMatches) continue;
      if (!s?.slug || hiddenSlugs.includes(s.slug)) continue;
      const isSchoolItem = s.slug === "school" || s.slug === "schools" || /\bschool\b|വിദ്യാലയം/i.test(`${s.slug} ${s.title ?? ""} ${s.titleMl ?? ""}`); if (resolvedCategory === "shop" && isSchoolItem) continue;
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

    // skipped local customSections in favor of unified DB/CMS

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
      setErrorMsg("ആവശ്യമായ വിവരങ്ങൾ പൂർണ്ണമാക്കുക.");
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
          throw new Error(data?.error || data?.message || "വിവരങ്ങൾ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setSuccessMsg("വിവരങ്ങൾ വിജയകരമായി സമർപ്പിച്ചു! (Admin approval pending)");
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
            notes: [
            suggestedSection.trim() ? `[SUGGESTED_SECTION: ${suggestedSection.trim()}]` : "",
            finalNotes || "",
          ].filter(Boolean).join(" | ") || undefined,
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
          throw new Error(data?.error || data?.message || "വിവരങ്ങൾ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setSuccessMsg("വിവരങ്ങൾ വിജയകരമായി സമർപ്പിച്ചു! (Admin approval pending)");
      }

      setName("");
      setPhone("");
      setAddress("");
      setNotes("");
      setSuggestedSection("");
      setVehicleNumber("KL 56 ");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "പിശക് സംഭവിച്ചു.");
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
      title="നമ്പർ ചേർക്കുക (Add Number)"
      subtitle="നമ്പർ ചേർക്കുക (Add Number)"
      back={backHref}
    >
      <div className="mx-auto max-w-xl space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setEntryMode("vehicle")}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              entryMode === "vehicle"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >വാഹനം / നാട്ടുവണ്ടി</button>
          <button
            type="button"
            onClick={() => setEntryMode("directory")}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              entryMode === "directory"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >പൊതു നമ്പർ / സ്ഥാപനം</button>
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

          {entryMode === "directory" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">വിഭാഗം (Section)</label>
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
                      {(sec as { titleMl?: string; malayalam?: string; title?: string }).titleMl || (sec as { malayalam?: string }).malayalam || (sec as { title?: string }).title || sec.slug} ({(sec as { title?: string; name?: string }).title || (sec as { name?: string }).name || ""})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">ഉപവിഭാഗം (Sub-Section)</label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- ഉപവിഭാഗം തിരഞ്ഞെടുക്കുക --</option>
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
                <label className="mb-1 block text-xs font-bold text-slate-700">വാഹന തരം (Vehicle Type)</label>
                <select
                  value={vehicleCategory}
                  onChange={(e) => setVehicleCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {(() => {
  const seenSlugs = new Set<string>();
  const seenLabels = new Set<string>();
  const opts: Array<{ value: string; label: string }> = [];
  const norm = (v: string) =>
    String(v || "")
      .trim()
      .toLowerCase()
      .replace(/traveler/g, "traveller")
      .replace(/taxi/g, "car");
  const addOpt = (rawSlug: string, label: string) => {
    const slug = String(rawSlug || "").trim();
    if (!slug) return;
    const kSlug = norm(slug);
    const kLbl = String(label || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (seenSlugs.has(kSlug) || (kLbl && seenLabels.has(kLbl))) return;
    seenSlugs.add(kSlug);
    if (kLbl) seenLabels.add(kLbl);
    opts.push({ value: slug, label });
  };
  for (const cat of CATEGORIES) {
    addOpt(cat.slug, `${cat.name} (${cat.malayalam})`);
  }
  for (const cms of cmsSubSections) {
    const slug = String(cms?.slug || "").toLowerCase();
    const parent = String(cms?.parentSlug || "").toLowerCase();
    const isVehCms =
      ["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"].includes(parent) ||
      slug.includes("driving-school") ||
      slug.includes("other-heavy");
    if (!isVehCms) continue;
    const labelMl = cms?.titleMl || cms?.title || cms?.slug;
    const labelEn = cms?.title || cms?.slug;
    addOpt(cms.slug, `${labelMl} (${labelEn})`);
  }
  for (const sub of availableSubs) {
    const slug = String(sub.slug || "").toLowerCase();
    const parent = String(sub.parentCategory || "").toLowerCase();
    const isVeh =
      ["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"].includes(parent) ||
      slug.includes("driving-school") ||
      slug.includes("other-heavy");
    if (!isVeh) continue;
    addOpt(sub.slug, `${sub.malayalam || sub.name} (${sub.name})`);
  }
  // append-vehicle-cms-subs
  const vehParents = new Set(["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"]);
  for (const cms of cmsSubSections) {
    const parent = String(cms?.parentSlug || "").trim().toLowerCase();
    if (!vehParents.has(parent)) continue;
    const slug = String(cms?.slug || "").trim();
    if (!slug || vehParents.has(slug.toLowerCase())) continue;
    const normSlug = slug.toLowerCase().replace(/_/g, "-").replace(/traveler/g, "traveller").replace(/taxi/g, "car");
    if (opts.some((o) => o.value.toLowerCase().replace(/_/g, "-").replace(/traveler/g, "traveller").replace(/taxi/g, "car") === normSlug)) continue;
    const labelMl = cms?.titleMl || cms?.title || slug;
    const labelEn = cms?.title || slug;
    opts.push({ value: slug, label: `${labelMl} (${labelEn})` });
  }
  return opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
})()}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">വാഹന നമ്പർ (Vehicle Reg. No.)</label>
                <Input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="KL 56 A 1234"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">സർവീസ് വിവരങ്ങൾ (Service Details)</label>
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
              {entryMode === "vehicle" ? "ഡ്രൈവർ / ഉടമയുടെ പേര് *" : "സ്ഥാപനത്തിന്റെ / വ്യക്തിയുടെ പേര് *"}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={entryMode === "vehicle" ? "ഡ്രൈവർ / ഉടമയുടെ പേര് *" : "സ്ഥാപനത്തിന്റെ / വ്യക്തിയുടെ പേര് *"}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">ഫോൺ നമ്പർ *</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98460 00000"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">പ്രദേശം / ടൗൺ (Town)</label>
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

          {entryMode === "directory" ? (
            <>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => setIsGlobal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                />എല്ലാ പ്രദേശങ്ങൾക്കും ബാധകം (All Towns / Global)</label>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">വിലാസം (Address)</label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="സ്ഥലം / ലാൻഡ്‌മാർക്ക്"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">കുറിപ്പുകൾ (Notes)</label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="സ്ഥലം / ലാൻഡ്‌മാർക്ക്"
                />
              </div>
            </>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? "സമർപ്പിക്കുന്നു..." : "സമർപ്പിക്കുക (Submit)"}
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
        <div className="p-6 text-center text-sm font-bold text-slate-600">ലോഡ് ചെയ്യുന്നു...</div>
      }
    >
      <AddNumberInner />
    </Suspense>
  );
}




