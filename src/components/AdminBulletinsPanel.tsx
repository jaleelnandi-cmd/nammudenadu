"use client";
import React, { useMemo, useState } from "react";
import {
  DEFAULT_BULLETIN_SECTIONS,
  type BulletinItem,
  type BulletinKind,
  type BulletinSectionMeta,
  type BulletinSubSection,
} from "@/lib/bulletins";

export default function AdminBulletinsPanel() {
  const [sections, setSections] = useState<BulletinSectionMeta[]>(DEFAULT_BULLETIN_SECTIONS);
  const [activeSection, setActiveSection] = useState<BulletinKind>("notice-board");
  const [activeSubSlug, setActiveSubSlug] = useState<string>("festivals-events");

  const [items, setItems] = useState<BulletinItem[]>([]);
  const [title, setTitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [externalUrl, setExternalUrl] = useState("");

  const [newSubMl, setNewSubMl] = useState("");
  const [newSubEn, setNewSubEn] = useState("");

  const currentSection = useMemo(
    () => sections.find((s) => s.slug === activeSection) ?? sections[0],
    [sections, activeSection]
  );

  const currentSub = useMemo(
    () =>
      currentSection.subSections.find((sub) => sub.slug === activeSubSlug) ??
      currentSection.subSections[0],
    [currentSection, activeSubSlug]
  );

  function selectSection(slug: BulletinKind) {
    setActiveSection(slug);
    const sec = sections.find((s) => s.slug === slug);
    if (sec && sec.subSections.length > 0) {
      setActiveSubSlug(sec.subSections[0].slug);
    } else {
      setActiveSubSlug("");
    }
  }

  function updateSectionNames(titleMl: string, subtitleEn: string) {
    setSections((prev) =>
      prev.map((s) => (s.slug === activeSection ? { ...s, titleMl, subtitleEn } : s))
    );
  }

  function updateSubSectionNames(subSlug: string, titleMl: string, subtitleEn: string) {
    setSections((prev) =>
      prev.map((s) => {
        if (s.slug !== activeSection) return s;
        return {
          ...s,
          subSections: s.subSections.map((sub) =>
            sub.slug === subSlug ? { ...sub, titleMl, subtitleEn } : sub
          ),
        };
      })
    );
  }

  function addSubSection(e: React.FormEvent) {
    e.preventDefault();
    const ml = newSubMl.trim();
    const en = newSubEn.trim() || "Sub Folder";
    if (!ml) return;
    const slug = `${ml
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sub"}-${Date.now().toString().slice(-4)}`;

    const created: BulletinSubSection = { slug, titleMl: ml, subtitleEn: en };
    setSections((prev) =>
      prev.map((s) =>
        s.slug === activeSection ? { ...s, subSections: [...s.subSections, created] } : s
      )
    );
    setActiveSubSlug(slug);
    setNewSubMl("");
    setNewSubEn("");
  }

  function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const next: BulletinItem = {
      id: String(Date.now()),
      section: activeSection,
      subSectionSlug: currentSub?.slug,
      title: title.trim(),
      imageUrl: imageUrl.trim() || undefined,
      externalUrl: externalUrl.trim() || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setItems((prev) => [next, ...prev]);
    setTitle("");
    setImageUrl("");
    setExternalUrl("");
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-6 rounded-xl border p-4">
      <div className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <button
            key={s.slug}
            type="button"
            onClick={() => selectSection(s.slug)}
            className={`rounded-lg border px-3 py-2 text-left ${
              activeSection === s.slug ? "bg-slate-900 text-white" : "bg-white text-slate-900"
            }`}
          >
            <div className="text-sm font-semibold">{s.titleMl}</div>
            <div className="text-[11px] opacity-75">{s.subtitleEn}</div>
          </button>
        ))}
      </div>

      <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
        <label className="text-xs font-medium">
          മെയിൻ ഫോൾഡർ - മലയാളം പേര് (Edit)
          <input
            className="mt-1 w-full rounded border bg-white px-2.5 py-1.5 text-sm"
            value={currentSection.titleMl}
            onChange={(e) => updateSectionNames(e.target.value, currentSection.subtitleEn)}
          />
        </label>
        <label className="text-xs font-medium">
          Main Folder - English Subtitle (Edit)
          <input
            className="mt-1 w-full rounded border bg-white px-2.5 py-1.5 text-sm"
            value={currentSection.subtitleEn}
            onChange={(e) => updateSectionNames(currentSection.titleMl, e.target.value)}
          />
        </label>
      </div>

      <div className="space-y-3 rounded-lg border p-3">
        <div className="text-xs font-semibold text-slate-700">സബ് ഫോൾഡറുകൾ (Sub-Folders)</div>
        <div className="flex flex-wrap gap-2">
          {currentSection.subSections.map((sub) => (
            <button
              key={sub.slug}
              type="button"
              onClick={() => setActiveSubSlug(sub.slug)}
              className={`rounded-md border px-2.5 py-1.5 text-left ${
                currentSub?.slug === sub.slug
                  ? "border-emerald-700 bg-emerald-50 text-emerald-950"
                  : "bg-white text-slate-800"
              }`}
            >
              <div className="text-xs font-semibold">{sub.titleMl}</div>
              <div className="text-[10px] opacity-75">{sub.subtitleEn}</div>
            </button>
          ))}
        </div>

        {currentSub ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs">
              സബ് ഫോൾഡർ - മലയാളം പേര് (Edit)
              <input
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                value={currentSub.titleMl}
                onChange={(e) =>
                  updateSubSectionNames(currentSub.slug, e.target.value, currentSub.subtitleEn)
                }
              />
            </label>
            <label className="text-xs">
              Sub-Folder - English (Edit)
              <input
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                value={currentSub.subtitleEn}
                onChange={(e) =>
                  updateSubSectionNames(currentSub.slug, currentSub.titleMl, e.target.value)
                }
              />
            </label>
          </div>
        ) : null}

        <form onSubmit={addSubSection} className="grid gap-2 pt-2 sm:grid-cols-3">
          <input
            className="rounded border px-2.5 py-1.5 text-sm"
            placeholder="പുതിയ സബ് ഫോൾഡർ (മലയാളം)"
            value={newSubMl}
            onChange={(e) => setNewSubMl(e.target.value)}
          />
          <input
            className="rounded border px-2.5 py-1.5 text-sm"
            placeholder="English subtitle (optional)"
            value={newSubEn}
            onChange={(e) => setNewSubEn(e.target.value)}
          />
          <button
            type="submit"
            className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-white"
          >
            + സബ് ഫോൾഡർ ചേർക്കുക
          </button>
        </form>
      </div>

      <form onSubmit={addItem} className="grid gap-3">
        <div className="text-xs text-slate-600">
          ചേർക്കുന്നത്: <strong>{currentSection.titleMl}</strong> /{" "}
          <strong>{currentSub?.titleMl ?? "-"}</strong>
        </div>
        <input
          className="rounded border px-3 py-2 text-sm"
          placeholder="തലക്കെട്ട് / അറിയിപ്പ്"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="rounded border px-3 py-2 text-sm"
          placeholder="JPG / ഫോട്ടോ URL (അല്ലെങ്കിൽ Storage ലിങ്ക്)"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
        />
        <input
          className="rounded border px-3 py-2 text-sm"
          placeholder="സൈറ്റ് / ഗ്രൂപ്പ് ലിങ്ക് (URL - optional)"
          value={externalUrl}
          onChange={(e) => setExternalUrl(e.target.value)}
        />
        <button
          type="submit"
          className="w-fit rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white"
        >
          Admin Only: ചേർക്കുക
        </button>
      </form>

      <div className="space-y-2">
        {items
          .filter(
            (x) =>
              x.section === activeSection &&
              (!currentSub || x.subSectionSlug === currentSub.slug)
          )
          .map((item) => (
            <div key={item.id} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="font-medium">{item.title}</div>
                <div className="text-xs text-slate-500">{item.createdAt}</div>
              </div>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="rounded border border-red-300 px-2.5 py-1 text-xs text-red-700"
              >
                Delete
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}