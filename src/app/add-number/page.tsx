"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { AppShell, Button, Input } from "@/components/ui";
import { CATEGORIES } from "@/lib/categories";
import {
  DIRECTORY_SECTIONS,
  getSubCategoriesForCategory,
  mapCustomMainSections,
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

function readLocalCustomSections(): CustomSectionItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("nv_custom_sections_v1");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readLocalHiddenSlugs(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("nv_hidden_section_slugs_v1");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function readLocalOverrides(): Record<string, { name?: string; malayalam?: string; emoji?: string }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("nv_section_overrides_v1");
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function AddNumberFormInner() {
  const searchParams = useSearchParams();

  const initialSection = searchParams.get("section") ?? "shops";
  const initialSub = searchParams.get("sub") ?? "";
  const initialCategory = searchParams.get("category") ?? "auto";
  const initialTown = searchParams.get("town") ?? "";
  const initialType = searchParams.get("type") ?? "";

  const [entryMode, setEntryMode] = useState<"directory" | "vehicle">(
    initialType === "vehicle" || Boolean(searchParams.get("category"))
      ? "vehicle"
      : "directory",
  );

  const [towns, setTowns] = useState<TownItem[]>([]);
  const [townId, setTownId] = useState<string>("");
  const [dbSections, setDbSections] = useState<DbSectionRow[]>([]);
  const [customSections, setCustomSections] = useState<CustomSectionItem[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<
    Record<string, { name?: string; malayalam?: string; emoji?: string }>
  >({});

  // Directory fields
  const [sectionSlug, setSectionSlug] = useState<string>(initialSection);
  const [subCategory, setSubCategory] = useState<string>(initialSub);
  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [isGlobal, setIsGlobal] = useState<boolean>(false);

  // Vehicle fields
  const [vehicleCategory, setVehicleCategory] = useState<string>(initialCategory);
  const [vehicleNumber, setVehicleNumber] = useState<string>("");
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
          const matched = list.find(
            (t) =>
              t.slug.toLowerCase() === initialTown.toLowerCase() ||
              String(t.id) === initialTown,
          );
          if (matched) {
            setTownId(String(matched.id));
            return;
          }
        }
        if (list.length > 0 && !townId) {
          setTownId(String(list[0].id));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [initialTown, townId]);

  const mergedSections = useMemo(() => {
    const base = DIRECTORY_SECTIONS.map((s) => ({
      slug: s.slug,
      title: s.title,
      malayalam: s.malayalam,
      emoji: s.emoji,
      categories: s.categories,
    }));

    for (const c of customSections) {
      if (c.parentSlug) continue;
      if (base.some((b) => b.slug === c.slug)) continue;
      base.push({
        slug: c.slug,
        title: c.name,
        malayalam: c.malayalam || c.name,
        emoji: c.emoji || "📌",
        categories: [c.slug as never],
      });
    }

    const mappedDb = mapCustomMainSections(
      dbSections.map((d, idx) => ({
        id: d.id ?? idx + 1,
        slug: d.slug,
        title: d.title,
        titleMl: d.titleMl || d.title,
        parentSlug: d.parentSlug ?? null,
        emoji: d.emoji || "📌",
        isTownSpecific: Boolean(d.isTownSpecific),
        sortOrder: 50,
        isActive: d.isActive !== false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    );

    for (const m of mappedDb) {
      const existingIdx = base.findIndex((b) => b.slug === m.slug);
      if (existingIdx >= 0) {
        base[existingIdx] = {
          ...base[existingIdx],
          title: m.title || base[existingIdx].title,
          malayalam: m.malayalam || m.title || base[existingIdx].malayalam,
          emoji: m.emoji || base[existingIdx].emoji,
        };
      } else {
        base.push({
          slug: m.slug,
          title: m.title,
          malayalam: m.malayalam || m.title,
          emoji: m.emoji || "📌",
          categories: m.categories,
        });
      }
    }

    return base
      .filter((s) => !hiddenSlugs.includes(s.slug))
      .map((s) => {
        const ov = overrides[s.slug];
        return {
          ...s,
          title: ov?.name || s.title,
          malayalam: ov?.malayalam ?? s.malayalam,
          emoji: ov?.emoji || s.emoji,
        };
      });
  }, [customSections, dbSections, hiddenSlugs, overrides]);

  const activeSection =
    mergedSections.find((s) => s.slug === sectionSlug) ?? mergedSections[0];
  const resolvedCategory = activeSection?.categories?.[0] ?? activeSection?.slug ?? "shop";

  const [cmsSubSections, setCmsSubSections] = useState<Array<{ slug: string; parentSlug: string; title: string; titleMl: string; emoji: string; badgeClass?: string }>>([]);

  useEffect(() => {
    let active = true;
    const targetSec = encodeURIComponent(activeSection?.slug || sectionSlug || "service");
    const townParam = townId ? `&townId=${encodeURIComponent(String(townId))}` : "";
    fetch(`/api/cms-sections?section=${targetSec}${townParam}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.ok && Array.isArray(data.subSections)) {
          setCmsSubSections(data.subSections);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection?.slug, sectionSlug, townId]);


  useEffect(() => {
    let active = true;
    const targetSec = encodeURIComponent(activeSection?.slug || sectionSlug || "service");
    const townParam = townId ? `&townId=${encodeURIComponent(String(townId))}` : "";
    fetch(`/api/cms-sections?section=${targetSec}${townParam}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.ok && Array.isArray(data.subSections)) {
          setCmsSubSections(data.subSections);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection?.slug, sectionSlug, townId]);

  const [subDropdownOpen, setSubDropdownOpen] = useState(false);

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

    if (cmsSubSections.length > 0) {
      return cmsSubSections
        .filter((s) => !hiddenSlugs.includes(s.slug))
        .map((s) => {
          const ov = overrides[s.slug];
          const dbRow = dbBySlug.get(s.slug);
          const customRow = customBySlug.get(s.slug);
          const engName = ov?.name || s.title || dbRow?.title || customRow?.name || s.slug;
          const mlName = ov?.malayalam ?? s.titleMl ?? dbRow?.titleMl ?? customRow?.malayalam ?? engName;
          const em = ov?.emoji || s.emoji || dbRow?.emoji || customRow?.emoji || "📌";
          return {
            slug: s.slug,
            name: engName,
            malayalam: mlName,
            emoji: em,
            parentCategory: resolvedCategory,
            badgeClass: s.badgeClass || "bg-slate-100 text-slate-700",
          };
        });
    }

    const libSubs = getSubCategoriesForCategory(resolvedCategory, dbSections as never) || [];
    const map = new Map<string, SubCategoryMeta>();
    for (const item of libSubs) {
      if (hiddenSlugs.includes(item.slug)) continue;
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
    return Array.from(map.values());
  }, [cmsSubSections, resolvedCategory, dbSections, customSections, hiddenSlugs, overrides]);
  useEffect(() => {
    if (initialSub) {
      setSubCategory(initialSub);
    } else if (availableSubs.length > 0 && !availableSubs.some((x) => x.slug === subCategory)) {
      setSubCategory(availableSubs[0].slug);
    }
  }, [sectionSlug, initialSub, availableSubs, subCategory]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!name.trim() || !phone.trim()) {
      setErrorMsg("പേരും ഫോൺ നമ്പറും നിർബന്ധമാണ്.");
      return;
    }

    setSubmitting(true);
    try {
      if (entryMode === "vehicle") {
        const res = await fetch("/api/drivers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            mobile: phone.trim(),
            vehicleCategory,
            vehicleNumber: vehicleNumber.trim() || "KL-00-XX-0000",
            vehicleNotes: vehicleNotes.trim() || "Available",
            townId: townId ? Number(townId) : null,
            isActive: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "വാഹന നമ്പർ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setSuccessMsg("വാഹന നമ്പർ വിജയകരമായി ചേർത്തു!");
      } else {
        const finalNotes = [
          subCategory ? `[SUB:${subCategory}]` : "",
          notes.trim(),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const res = await fetch("/api/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            category: resolvedCategory,
            subCategory: subCategory || null,
            serviceType: subCategory || null,
            address: address.trim() || "Nandi Bazar",
            notes: finalNotes || undefined,
            townId: isGlobal ? null : townId ? Number(townId) : null,
            isGlobal,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "നമ്പർ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setSuccessMsg("നമ്പർ വിജയകരമായി ചേർത്തു! (Admin approval pending)");
      }

      setName("");
      setPhone("");
      setAddress("");
      setNotes("");
      setVehicleNumber("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "പിശക് സംഭവിച്ചു.");
    } finally {
      setSubmitting(false);
    }
  }

  const backHref =
    entryMode === "vehicle"
      ? `/category/${encodeURIComponent(vehicleCategory)}`
      : `/directory/${encodeURIComponent(sectionSlug || "shops")}`;

  return (
    <AppShell
      title="നമ്പർ ചേർക്കുക (Add Number)"
      subtitle="കടകൾ, സർവ്വീസുകൾ അല്ലെങ്കിൽ വാഹന നമ്പറുകൾ ചേർക്കുക"
    >
      <div className="mx-auto max-w-xl space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setEntryMode("directory")}
            className={`rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
              entryMode === "directory"
                ? "bg-emerald-700 text-white shadow"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            🏪 കട / സർവ്വീസ് നമ്പർ
          </button>
          <button
            type="button"
            onClick={() => setEntryMode("vehicle")}
            className={`rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
              entryMode === "vehicle"
                ? "bg-emerald-700 text-white shadow"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            🛺 വാഹന നമ്പർ
          </button>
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
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  വിഭാഗം (Section)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSubDropdownOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left shadow-sm transition hover:border-emerald-500 focus:border-emerald-600 focus:outline-none"
                  >
                    {(() => {
                      const currentSub = availableSubs.find((x) => x.slug === subCategory);
                      if (!currentSub) {
                        return (
                          <span style={{ fontFamily: "'Manjari', sans-serif" }} className="text-sm font-bold text-slate-800">
                            -- സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുക --
                          </span>
                        );
                      }
                      return (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-base leading-none">{currentSub.emoji}</span>
                          <span style={{ fontFamily: "'Manjari', sans-serif" }} className="text-sm font-bold text-slate-950">
                            {currentSub.malayalam}
                          </span>
                          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-extrabold text-indigo-700">
                            ({currentSub.name})
                          </span>
                        </span>
                      );
                    })()}
                    <span className="text-xs font-bold text-slate-700">▼</span>
                  </button>

                  {subDropdownOpen ? (
                    <div className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setSubCategory("");
                          setSubDropdownOpen(false);
                        }}
                        style={{ fontFamily: "'Manjari', sans-serif" }}
                        className="flex w-full items-center px-3.5 py-2 text-left text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        -- സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുക --
                      </button>
                      {availableSubs.map((sub) => {
                        const isSelected = sub.slug === subCategory;
                        return (
                          <button
                            key={sub.slug}
                            type="button"
                            onClick={() => {
                              setSubCategory(sub.slug);
                              setSubDropdownOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${isSelected ? "bg-emerald-50 text-emerald-950" : "hover:bg-slate-50"}`}
                          >
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="text-base leading-none">{sub.emoji}</span>
                              <span style={{ fontFamily: "'Manjari', sans-serif" }} className="text-sm font-bold text-slate-950">
                                {sub.malayalam}
                              </span>
                              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-extrabold text-indigo-700">
                                ({sub.name})
                              </span>
                            </span>
                            {isSelected ? <span className="text-xs font-extrabold text-emerald-700">✓</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  സബ്-സെക്ഷൻ (Sub-Section)
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുക --</option>
                  {availableSubs.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.emoji} {sub.malayalam} ({sub.name})
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  വാഹന വിഭാഗം (Vehicle Category)
                </label>
                <select
                  value={vehicleCategory}
                  onChange={(e) => setVehicleCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.emoji} {cat.name} ({cat.malayalam})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  വാഹന നമ്പർ (Vehicle Reg. No.)
                </label>
                <Input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="ഉദാ: KL 56 A 1234"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              പേര് / സ്ഥാപനത്തിന്റെ പേര് *
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="പേര് നൽകുക"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              ഫോൺ നമ്പർ *
            </label>
            <Input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10 അക്ക മൊബൈൽ നമ്പർ"
            />
          </div>

          {entryMode === "directory" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  പ്രദേശം / ടൗൺ (Town)
                </label>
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

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => setIsGlobal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                />
                എല്ലാ ടൗണുകളിലും കാണിക്കുക (All Towns / Global)
              </label>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  വിലാസം (Address)
                </label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="സ്ഥലം / ലാൻഡ്‌മാർക്ക്"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  കുറിപ്പ് (Notes)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="സമയം, സേവന വിവരങ്ങൾ (ഓപ്ഷണൽ)"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                സർവ്വീസ് വിവരങ്ങൾ (Notes)
              </label>
              <Input
                value={vehicleNotes}
                onChange={(e) => setVehicleNotes(e.target.value)}
                placeholder="Day & night service"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Link
              href={backHref}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
            >
              റദ്ദാക്കുക
            </Link>
            <Button type="submit" disabled={submitting}>
              {submitting ? "സേവ് ചെയ്യുന്നു..." : "നമ്പർ സമർപ്പിക്കുക"}
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

export default function AddNumberPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm font-semibold text-slate-600">
          ലോഡ് ചെയ്യുന്നു...
        </div>
      }
    >
      <AddNumberFormInner />
    </Suspense>
  );
}
