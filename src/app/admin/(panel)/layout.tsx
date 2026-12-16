"use client";

import React, { useEffect, useMemo, useState, type ReactNode } from "react";
import { AdminNav } from "@/components/AdminNav";
import { Button, Input, Alert } from "@/components/ui";
import {
  DIRECTORY_CATEGORIES,
  getSubCategoriesForCategory,
  type SubCategoryMeta,
} from "@/lib/directory";

type SectionCardItem = {
  slug: string;
  name: string;
  malayalam?: string;
  emoji: string;
  parentSlug?: string;
  isCustom?: boolean;
};

const ORDER_KEY = "nammude_nadu_section_order_v1";
const HIDDEN_KEY = "a2kerala_hidden_sections_v1";
const CUSTOM_KEY = "a2kerala_custom_sections_v1";
const OVERRIDES_KEY = "a2kerala_section_overrides_v1";

function SimpleModal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
          <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-0.5 text-sm font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function HomePagePreviewPanel() {
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<string[]>([]);
  const [customSections, setCustomSections] = useState<SectionCardItem[]>([]);
  const [dbSubSections, setDbSubSections] = useState<Array<{ slug: string; parentSlug?: string | null; title?: string; titleMl?: string; emoji?: string | null; isActive?: boolean }>>([]);
  const [overrides, setOverrides] = useState<Record<string, { name?: string; malayalam?: string; emoji?: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [secModalOpen, setSecModalOpen] = useState(false);
  const [secMode, setSecMode] = useState<"create" | "edit">("create");
  const [secTargetSlug, setSecTargetSlug] = useState("");
  const [secName, setSecName] = useState("");
  const [secNameMl, setSecNameMl] = useState("");
  const [secEmoji, setSecEmoji] = useState("");

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subMode, setSubMode] = useState<"create" | "edit">("create");
  const [subParentSlug, setSubParentSlug] = useState("shop");
  const [subTargetSlug, setSubTargetSlug] = useState("");
  const [subName, setSubName] = useState("");
  const [subNameMl, setSubNameMl] = useState("");
  const [subEmoji, setSubEmoji] = useState("");

  useEffect(() => {
    try {
      const ordRaw = window.localStorage.getItem(ORDER_KEY);
      if (ordRaw) {
        const parsed = JSON.parse(ordRaw);
        if (Array.isArray(parsed)) setSectionOrder(parsed.filter((x): x is string => typeof x === "string"));
      }
      const hidRaw = window.localStorage.getItem(HIDDEN_KEY);
      if (hidRaw) {
        const parsed = JSON.parse(hidRaw);
        if (Array.isArray(parsed)) setHiddenSlugs(parsed.filter((x): x is string => typeof x === "string"));
      }
      const cusRaw = window.localStorage.getItem(CUSTOM_KEY);
      if (cusRaw) {
        const parsed = JSON.parse(cusRaw);
        if (Array.isArray(parsed)) setCustomSections(parsed);
      }
      const ovRaw = window.localStorage.getItem(OVERRIDES_KEY);
      if (ovRaw) {
        const parsed = JSON.parse(ovRaw);
        if (parsed && typeof parsed === "object") setOverrides(parsed);
      }
    } catch {}
  }, []);

  function persistAll(
    nextOrder: string[],
    nextHidden: string[],
    nextCustom: SectionCardItem[],
    nextOverrides: Record<string, { name?: string; malayalam?: string; emoji?: string }>,
  ) {
    setSectionOrder(nextOrder);
    setHiddenSlugs(nextHidden);
    setCustomSections(nextCustom);
    setOverrides(nextOverrides);
    try {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(nextOrder));
      window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(nextHidden));
      window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(nextCustom));
      window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(nextOverrides));
    } catch {}
  }

  const allSections = useMemo<SectionCardItem[]>(() => {
    const baseList: SectionCardItem[] = DIRECTORY_CATEGORIES.map((c) => ({
      slug: c.slug,
      name: (c as { name?: string; title?: string }).name || (c as { title?: string }).title || c.slug,
      malayalam: (c as { malayalam?: string; shortMl?: string }).malayalam || (c as { shortMl?: string }).shortMl,
      emoji: c.emoji,
    }));
    const customMains = customSections.filter((s) => !s.parentSlug);
    const naattuvandiSec: SectionCardItem = { slug: "vehicles", name: "Vehicle", malayalam: "വാഹനം", emoji: "" };
    const merged = [...baseList];
    if (!merged.some((m) => m.slug === "naattuvandi" || m.slug === "vehicles" || m.slug === "vehicle")) {
      merged.push(naattuvandiSec);
    }
    for (const cm of customMains) {
      if (!merged.some((m) => m.slug === cm.slug)) {
        merged.push(cm);
      }
    }
    const visible = merged
      .filter((s) => !hiddenSlugs.includes(s.slug))
      .map((s) => {
        const ov = overrides[s.slug];
        return ov
          ? {
              ...s,
              name: ov.name || s.name,
              malayalam: ov.malayalam ?? s.malayalam,
              emoji: ov.emoji || s.emoji,
            }
          : s;
      });

    if (!sectionOrder.length) return visible;
    const rank = new Map<string, number>();
    sectionOrder.forEach((slug, i) => rank.set(slug, i));
    return [...visible].sort((a, b) => {
      const ra = rank.has(a.slug) ? rank.get(a.slug)! : 9999;
      const rb = rank.has(b.slug) ? rank.get(b.slug)! : 9999;
      return ra - rb;
    });
  }, [customSections, hiddenSlugs, overrides, sectionOrder]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/sections', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data) ? data : (Array.isArray(data.sections) ? data.sections : []);
        setDbSubSections(list.filter((s: { parentSlug?: string | null; isActive?: boolean }) => Boolean(s.parentSlug) && s.isActive !== false));
      })
      .catch(() => null);
    return () => { active = false; };
  }, []);

  function getSubsFor(parentSlug: string): SubCategoryMeta[] {
    const normalizedParent = parentSlug.replace(/-/g, "_");
    const matchesParent = (p?: string | null) => {
      if (!p) return false;
      const np = p.replace(/-/g, "_");
      return (
        np === normalizedParent ||
        (normalizedParent === "emergency" && np === "emergency_numbers") ||
        (normalizedParent === "emergency_numbers" && np === "emergency") ||
        (normalizedParent === "hospital" && np === "hospitals") ||
        (normalizedParent === "hospitals" && np === "hospital") ||
        (normalizedParent === "representatives" && np === "public_representatives") ||
        (normalizedParent === "public_representatives" && np === "representatives")
      );
    };

    const libSubs = getSubCategoriesForCategory(parentSlug, customSections as never) || [];
    const extraSubs = customSections
      .filter((s) => matchesParent(s.parentSlug) && !hiddenSlugs.includes(s.slug))
      .map((s) => ({
        slug: s.slug,
        name: s.name,
        malayalam: s.malayalam || s.name,
        emoji: s.emoji || "",
        parentCategory: parentSlug,
        badgeClass: "bg-slate-100 text-slate-700",
      }));
    const dbSubs: SubCategoryMeta[] = dbSubSections
      .filter((s) => matchesParent(s.parentSlug) && !hiddenSlugs.includes(s.slug))
      .map((s) => ({
        slug: s.slug,
        name: s.title || s.slug,
        malayalam: s.titleMl || s.title || s.slug,
        emoji: s.emoji || "",
        parentCategory: parentSlug,
        badgeClass: "bg-slate-100 text-slate-700",
      }));

    const map = new Map<string, SubCategoryMeta>();
    for (const item of [...libSubs, ...extraSubs, ...dbSubs]) {
      if (hiddenSlugs.includes(item.slug)) continue;
      const ov = overrides[item.slug];
      map.set(item.slug, {
        ...item,
        name: ov?.name || item.name,
        malayalam: ov?.malayalam ?? item.malayalam,
        emoji: ov?.emoji || item.emoji,
      });
    }
    return Array.from(map.values());
  }

  function moveFolder(slug: string, dir: "up" | "down") {
    const slugs = allSections.map((s) => s.slug);
    const idx = slugs.indexOf(slug);
    if (idx === -1) return;
    const target = dir === "up" ? idx - 1 : idx + 1;
    if (target < 0 || target >= slugs.length) return;
    const next = [...slugs];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    persistAll(next, hiddenSlugs, customSections, overrides);
    setNotice(`Moved "${slug}" ${dir}.`);
  }

  function openNewSection() {
    setSecMode("create");
    setSecTargetSlug("");
    setSecName("");
    setSecNameMl("");
    setSecEmoji("");
    setSecModalOpen(true);
  }

  function openEditSection(sec?: SectionCardItem) {
    const chosen = sec || allSections[0];
    if (!chosen) return;
    setSecMode("edit");
    setSecTargetSlug(chosen.slug);
    setSecName(chosen.name);
    setSecNameMl(chosen.malayalam || "");
    setSecEmoji(chosen.emoji || "");
    setSecModalOpen(true);
  }

  function saveSection(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = secName.trim();
    if (!cleanName) return;
    const cleanMl = secNameMl.trim() || cleanName;
    const cleanEmoji = secEmoji.trim() || "";

    if (secMode === "create") {
      const slug =
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || `section-${Date.now()}`;
      const newSec: SectionCardItem = {
        slug,
        name: cleanName,
        malayalam: cleanMl,
        emoji: cleanEmoji,
        isCustom: true,
      };
      const nextCustom = [...customSections.filter((s) => s.slug !== slug), newSec];
      const nextHidden = hiddenSlugs.filter((s) => s !== slug);
      const nextOrder = [...sectionOrder.filter((s) => s !== slug), slug];
      persistAll(nextOrder, nextHidden, nextCustom, overrides);
      void fetch("/api/admin/sections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: cleanName, titleMl: cleanMl, parentSlug: null, emoji: cleanEmoji }) }).catch(() => null);
      setNotice(`Added section "${cleanName}".`);
      setSecModalOpen(false);
    } else {
      const nextOverrides = {
        ...overrides,
        [secTargetSlug]: { name: cleanName, malayalam: cleanMl, emoji: cleanEmoji },
      };
      const nextCustom = customSections.map((s) =>
        s.slug === secTargetSlug ? { ...s, name: cleanName, malayalam: cleanMl, emoji: cleanEmoji } : s,
      );
      persistAll(sectionOrder, hiddenSlugs, nextCustom, nextOverrides);
      void fetch("/api/admin/sections", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: secTargetSlug, title: cleanName, titleMl: cleanMl, parentSlug: null, emoji: cleanEmoji }) }).catch(() => null);
      setNotice(`Updated section "${cleanName}".`);
      setSecModalOpen(false);
    }
    setSecModalOpen(false);
  }

  async function deleteSection(sec: SectionCardItem) {
    if (!window.confirm(`Delete section "${sec.name}"?`)) return;
    try {
      await fetch(`/api/admin/sections?slug=${encodeURIComponent(sec.slug)}`, { method: "DELETE" }).catch(() => null);
    } finally {
      const nextHidden = hiddenSlugs;
            const nextCustom = customSections.filter((s) => s.slug !== sec.slug && s.parentSlug !== sec.slug);
      const nextOrder = sectionOrder.filter((s) => s !== sec.slug);
      const nextOverrides = { ...overrides };
      delete nextOverrides[sec.slug];
      persistAll(nextOrder, nextHidden, nextCustom, nextOverrides);
      setNotice(`Removed section "${sec.name}".`);
    }
  }

  function openNewSubSection(parentSlug?: string) {
    setSubMode("create");
    setSubParentSlug(parentSlug || allSections[0]?.slug || "shop");
    setSubTargetSlug("");
    setSubName("");
    setSubNameMl("");
    setSubEmoji("");
    setSubModalOpen(true);
  }

  function openEditSubSection(parentSlug: string, sub?: SubCategoryMeta) {
    const list = getSubsFor(parentSlug);
    const chosen = sub || list[0];
    setSubMode("edit");
    setSubParentSlug(parentSlug);
    setSubTargetSlug(chosen?.slug || "");
    setSubName(chosen?.name || "");
    setSubNameMl(chosen?.malayalam || "");
    setSubEmoji(chosen?.emoji || "");
    setSubModalOpen(true);
  }

  function saveSubSection(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = subName.trim();
    if (!cleanName) return;
    const cleanMl = subNameMl.trim() || cleanName;
    const cleanEmoji = subEmoji.trim() || "";

    if (subMode === "create") {
      const slug = `${subParentSlug}-${
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || Date.now()
      }`;
      const newSub: SectionCardItem = {
        slug,
        name: cleanName,
        malayalam: cleanMl,
        emoji: cleanEmoji,
        parentSlug: subParentSlug,
        isCustom: true,
      };
      const nextCustom = [...customSections.filter((s) => s.slug !== slug), newSub];
      const nextHidden = hiddenSlugs.filter((s) => s !== slug);
      persistAll(sectionOrder, nextHidden, nextCustom, overrides);
      setNotice(`Added sub-section "${cleanName}".`);
      setSubModalOpen(false);
    } else if (subTargetSlug) {
      const nextOverrides = {
        ...overrides,
        [subTargetSlug]: { name: cleanName, malayalam: cleanMl, emoji: cleanEmoji },
      };
      const nextCustom = customSections.map((s) =>
        s.slug === subTargetSlug ? { ...s, name: cleanName, malayalam: cleanMl, emoji: cleanEmoji } : s,
      );
      const nextHidden = hiddenSlugs.filter((s) => s !== subTargetSlug);
      persistAll(sectionOrder, nextHidden, nextCustom, nextOverrides);
      void fetch("/api/admin/sections", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: subTargetSlug, title: cleanName, titleMl: cleanMl, parentSlug: subParentSlug, emoji: cleanEmoji }) }).catch(() => null);
      setNotice(`Updated sub-section "${cleanName}".`);
      setSubModalOpen(false);
    }
    setSubModalOpen(false);
  }

  async function deleteSubSection(sub: SubCategoryMeta) {
    if (!window.confirm(`Delete sub-section "${sub.name}"?`)) return;
    try {
      await fetch(`/api/admin/sections?slug=${encodeURIComponent(sub.slug)}`, { method: "DELETE" }).catch(() => null);
    } finally {
      const nextHidden = hiddenSlugs.includes(sub.slug) ? hiddenSlugs : [...hiddenSlugs, sub.slug];
      const nextCustom = customSections.filter((s) => s.slug !== sub.slug);
      persistAll(sectionOrder, nextHidden, nextCustom, overrides);
      setNotice(`Removed sub-section "${sub.name}".`);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Home Page Preview</h1>
          <p className="text-xs text-slate-600">
            Rearrange folders with ↑ / ↓, and manage Sections, Sub-Sections, and Backup in one place.
          </p>
        </div>
        <a
          href="/"
          className="rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
        >
          View Live Home
        </a>
      </div>

      <AdminNav
        activeTab="preview"
        onChange={(tab) => {
          const map: Record<string, string> = {
            overview: "/admin",
            towns: "/admin/towns",
            listings: "/admin/listings",
            preview: "/admin?preview=1",
            settings: "/admin/settings",
          };
          window.location.href = map[tab] || "/admin";
        }}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <Button type="button" variant="primary" size="sm" onClick={openNewSection}>
          + Section
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => openEditSection()}>
          Edit Section
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => openNewSubSection()}>
          + Sub-Section
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openEditSubSection(allSections[0]?.slug || "shop")}
        >
          Edit Sub
        </Button>
        <a
          href="/api/admin/backup"
          download={`nammudenadu-backup-${new Date().toISOString().slice(0, 10)}.json`}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          Backup
        </a>
        <label className="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
          Upload Backup
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (!window.confirm("Restore data from this backup file?")) return;
              try {
                const text = await file.text();
                const res = await fetch("/api/admin/backup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: text,
                });
                if (!res.ok) {
                  setError("Backup upload failed.");
                } else {
                  setNotice("Backup uploaded successfully!");
                }
              } catch {
                setError("Invalid backup file.");
              } finally {
                e.target.value = "";
              }
            }}
          />
        </label>
      </div>

      {notice ? (
        <div className="mb-3">
          <Alert kind="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-3">
          <Alert kind="error">{error}</Alert>
        </div>
      ) : null}

      <div className="max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {allSections.map((sec, idx) => {
            const subs = getSubsFor(sec.slug);
            return (
              <div
                key={sec.slug}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
              >
                <div className="flex items-center justify-between gap-1 pb-1.5">
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                    #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFolder(sec.slug, "up")}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-white disabled:opacity-35"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === allSections.length - 1}
                      onClick={() => moveFolder(sec.slug, "down")}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-white disabled:opacity-35"
                    >
                      ↓
                    </button>
                  </div>
                </div>

                <div className="my-1.5 flex flex-col items-center rounded-xl bg-slate-50 py-3 text-center">
                  <span className="text-2xl leading-none">{sec.emoji}</span>
                  <span className="mt-1.5 line-clamp-1 text-xs font-extrabold text-slate-900">
                    {sec.malayalam || sec.name}
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] font-semibold text-slate-500">
                    {sec.name}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => openEditSection(sec)}
                    className="flex-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewSubSection(sec.slug)}
                    className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    + Sub
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSection(sec)}
                    className="rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>

                {subs.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                    {subs.map((sub) => (
                      <span
                        key={sub.slug}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                      >
                        <button
                          type="button"
                          onClick={() => openEditSubSection(sec.slug, sub)}
                          className="hover:underline"
                        >
                          {sub.malayalam || sub.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteSubSection(sub)}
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

      <SimpleModal open={secModalOpen} onClose={() => setSecModalOpen(false)} title={secMode === "create" ? "Add Section" : "Edit Section"}>
        <form onSubmit={saveSection} className="space-y-3">
          {secMode === "edit" ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Choose Section</label>
              <select
                value={secTargetSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setSecTargetSlug(slug);
                  const optionsList: SectionCardItem[] = [
                    ...DIRECTORY_CATEGORIES.map((c) => ({
                      slug: c.slug,
                      name: (c as { name?: string; title?: string }).name || (c as { title?: string }).title || c.slug,
                      malayalam: (c as { malayalam?: string; shortMl?: string }).malayalam || (c as { shortMl?: string }).shortMl,
                      emoji: c.emoji,
                    })),
                    { slug: "vehicles", name: "Vehicle", malayalam: "വാഹനം", emoji: "" },
                    ...customSections.filter((s) => !s.parentSlug),
                  ].filter((item, idx, arr) => arr.findIndex((x) => x.slug === item.slug) === idx);
                  const found = optionsList.find((s) => s.slug === slug);
                  if (found) {
                    const ov = overrides[slug];
                    setSecName(ov?.name || found.name);
                    setSecNameMl(ov?.malayalam ?? found.malayalam ?? "");
                    setSecEmoji(ov?.emoji || found.emoji || "");
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {(() => {
                  const baseWithNaattu: SectionCardItem[] = [
                    ...DIRECTORY_CATEGORIES.map((c) => ({
                      slug: c.slug,
                      name: (c as { name?: string; title?: string }).name || (c as { title?: string }).title || c.slug,
                      malayalam: (c as { malayalam?: string; shortMl?: string }).malayalam || (c as { shortMl?: string }).shortMl,
                      emoji: c.emoji,
                    })),
                    { slug: "vehicles", name: "Vehicle", malayalam: "വാഹനം", emoji: "" },
                    ...customSections.filter((s) => !s.parentSlug),
                  ];
                  const deduped = baseWithNaattu.filter((item, idx, arr) => arr.findIndex((x) => x.slug === item.slug) === idx && !hiddenSlugs.includes(item.slug));
                  return deduped.map((sec) => {
                    const ov = overrides[sec.slug];
                    const title = ov?.name || sec.name;
                    const ml = ov?.malayalam ?? sec.malayalam;
                    const ic = ov?.emoji || sec.emoji;
                    return (
                  <option key={sec.slug} value={sec.slug}>
                    {ic} {title}{ml ? ` (${ml})` : ""}
                  </option>
                    );
                  });
                })()}
              </select>
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Section Name (English)</label>
            <Input value={secName} onChange={(e) => setSecName(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Section Name (Malayalam)</label>
            <Input value={secNameMl} onChange={(e) => setSecNameMl(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Icon / Emoji</label>
            <Input value={secEmoji} onChange={(e) => setSecEmoji(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            <div>
              {secMode === "edit" && secTargetSlug ? (
                <Button
                  type="button"
                  variant="danger"
                  onClick={async () => {
                    const currentTitle = secName.trim() || secTargetSlug;
                    if (!window.confirm(`Delete section "${currentTitle}"?`)) return;
                    try {
                      await fetch(`/api/admin/sections?slug=${encodeURIComponent(secTargetSlug)}`, { method: "DELETE" }).catch(() => null);
                    } finally {
                      const nextHidden = hiddenSlugs.includes(secTargetSlug) ? hiddenSlugs : [...hiddenSlugs, secTargetSlug];
                                            const nextCustom = customSections.filter((s) => s.slug !== secTargetSlug && s.parentSlug !== secTargetSlug);
                      const nextOrder = sectionOrder.filter((s) => s !== secTargetSlug);
                      const nextOverrides = { ...overrides };
                      delete nextOverrides[secTargetSlug];
                      persistAll(nextOrder, nextHidden, nextCustom, nextOverrides);
                      setNotice(`Removed section "${currentTitle}".`);
                      setSecModalOpen(false);
                    }
                  }}
                >
                  Delete
                </Button>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSecModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Section
              </Button>
            </div>
          </div>
        </form>
      </SimpleModal>

      <SimpleModal open={subModalOpen} onClose={() => setSubModalOpen(false)} title={subMode === "create" ? "Add Sub-Section" : "Edit Sub-Section"}>
        <form onSubmit={saveSubSection} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Parent Section</label>
            <select
              value={subParentSlug}
              onChange={(e) => {
                const nextParent = e.target.value;
                setSubParentSlug(nextParent);
                if (subMode === "edit") {
                  const nextSubs = getSubsFor(nextParent);
                  const firstSub = nextSubs[0];
                  setSubTargetSlug(firstSub?.slug || "");
                  setSubName(firstSub?.name || "");
                  setSubNameMl(firstSub?.malayalam || "");
                  setSubEmoji(firstSub?.emoji || "??");
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {allSections.map((sec) => (
                <option key={sec.slug} value={sec.slug}>
                  {sec.emoji} {sec.name}
                </option>
              ))}
            </select>
          </div>
          {subMode === "edit" ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Choose Sub-Section</label>
              <select
                value={subTargetSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setSubTargetSlug(slug);
                  const found = getSubsFor(subParentSlug).find((x) => x.slug === slug);
                  if (found) {
                    setSubName(found.name);
                    setSubNameMl(found.malayalam || "");
                    setSubEmoji(found.emoji || "");
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {getSubsFor(subParentSlug).map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.emoji} {s.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Sub-Section Name (English)</label>
            <Input value={subName} onChange={(e) => setSubName(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Sub-Section Name (Malayalam)</label>
            <Input value={subNameMl} onChange={(e) => setSubNameMl(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Icon / Emoji</label>
            <Input value={subEmoji} onChange={(e) => setSubEmoji(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            <div>
              {subMode === "edit" && subTargetSlug ? (
                <Button
                  type="button"
                  variant="danger"
                  onClick={async () => {
                    const currentTitle = subName.trim() || subTargetSlug;
                    if (!window.confirm(`Delete sub-section "${currentTitle}"?`)) return;
                    try {
                      await fetch(`/api/admin/sections?slug=${encodeURIComponent(subTargetSlug)}`, { method: "DELETE" }).catch(() => null);
                    } finally {
                      const nextHidden = hiddenSlugs.includes(subTargetSlug) ? hiddenSlugs : [...hiddenSlugs, subTargetSlug];
                      const nextCustom = customSections.filter((s) => s.slug !== subTargetSlug);
                      persistAll(sectionOrder, nextHidden, nextCustom, overrides);
                      setNotice(`Removed sub-section "${currentTitle}".`);
                      setSubModalOpen(false);
                    }
                  }}
                >
                  Delete
                </Button>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSubModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Sub-Section
              </Button>
            </div>
          </div>
        </form>
      </SimpleModal>
    </div>
  );
}

export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      setShowPreview(params.get("preview") === "1");
    } catch {
      setShowPreview(false);
    }
  }, []);

  if (showPreview) {
    return <HomePagePreviewPanel />;
  }

  return children;
}
