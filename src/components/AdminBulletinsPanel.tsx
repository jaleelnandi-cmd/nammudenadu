"use client";
import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_BULLETIN_SECTIONS,
  type BulletinItem,
  type BulletinKind,
  type BulletinSectionMeta,
  type BulletinSubSection,
} from "@/lib/bulletins";

async function compressImageToDataUrl(file: File, maxWidth = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("File read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Image load failed"));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminBulletinsPanel() {
  const [sections, setSections] = useState<BulletinSectionMeta[]>(DEFAULT_BULLETIN_SECTIONS);
  const [activeSection, setActiveSection] = useState<BulletinKind>("notice-board");
  const [activeSubSlug, setActiveSubSlug] = useState<string>("festivals-events");

  const [items, setItems] = useState<BulletinItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  const [title, setTitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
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

  async function loadItems() {
    setLoadingItems(true);
    try {
      const res = await fetch("/api/bulletins", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.items)) {
        setItems(data.items);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingItems(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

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

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadStatus("");
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setImageUrl(compressedDataUrl);
      setFileName(file.name);
      setUploadStatus("ഫോട്ടോ സെലക്ട് ചെയ്തു (പ്രിവ്യൂ തയാർ). സേവ് ചെയ്യുമ്പോൾ DB-യിൽ ചേരും.");
    } catch {
      setUploadStatus("ഫോട്ടോ ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല. മറ്റൊരു ഫോട്ടോ ശ്രമിക്കുക.");
    } finally {
      setUploading(false);
    }
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || saving) return;

    setSaving(true);
    setSaveMessage("");
    try {
      const res = await fetch("/api/bulletins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: activeSection,
          subSectionSlug: currentSub?.slug,
          title: title.trim(),
          imageUrl: imageUrl.trim() || undefined,
          externalUrl: externalUrl.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setSaveMessage(data?.error || "DB-യിൽ സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല. bulletin_items ടേബിൾ ഉണ്ടോ എന്ന് ചെക്ക് ചെയ്യുക.");
        return;
      }

      setItems((prev) => [data.item as BulletinItem, ...prev]);
      setTitle("");
      setImageUrl("");
      setFileName("");
      setUploadStatus("");
      setExternalUrl("");
      setSaveMessage("സേവ് ആയി! /bulletins പേജിൽ ഇപ്പോൾ എല്ലാവർക്കും കാണാം.");
    } catch {
      setSaveMessage("നെറ്റ്‌വർക്ക് പിശക്. വീണ്ടും ശ്രമിക്കുക.");
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(id: string) {
    try {
      const res = await fetch(`/api/bulletins?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setItems((prev) => prev.filter((x) => x.id !== id));
      }
    } catch {
      // ignore transient errors
    }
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

        <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              <span>Choose File (ഫോണിൽ നിന്ന് ഫോട്ടോ)</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {fileName ? (
              <span className="text-xs text-slate-600">{fileName}</span>
            ) : (
              <span className="text-xs text-slate-500">JPG / PNG / WebP</span>
            )}
          </div>

          <input
            className="w-full rounded border bg-white px-3 py-2 text-sm"
            placeholder="അല്ലെങ്കിൽ JPG / ഫോട്ടോ URL (optional)"
            value={imageUrl.startsWith("data:") ? "" : imageUrl}
            onChange={(e) => {
              setImageUrl(e.target.value);
              setFileName("");
              setUploadStatus("");
            }}
          />

          {uploading ? (
            <div className="text-xs text-slate-600">ഫോട്ടോ തയാറാക്കുന്നു...</div>
          ) : null}
          {uploadStatus ? (
            <div className="text-xs text-emerald-700">{uploadStatus}</div>
          ) : null}
          {imageUrl ? (
            <div className="flex items-center gap-3 pt-1">
              <img
                src={imageUrl}
                alt="Preview"
                className="h-20 w-28 rounded-lg border object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImageUrl("");
                  setFileName("");
                  setUploadStatus("");
                }}
                className="rounded border border-red-300 bg-white px-2.5 py-1 text-xs text-red-700"
              >
                ഫോട്ടോ മാറ്റുക
              </button>
            </div>
          ) : null}
        </div>

        <input
          className="rounded border px-3 py-2 text-sm"
          placeholder="സൈറ്റ് / ഗ്രൂപ്പ് ലിങ്ക് (URL - optional)"
          value={externalUrl}
          onChange={(e) => setExternalUrl(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="w-fit rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "സേവ് ചെയ്യുന്നു..." : "Admin Only: ചേർക്കുക"}
          </button>
          {saveMessage ? (
            <span className="text-xs font-medium text-slate-700">{saveMessage}</span>
          ) : null}
        </div>
      </form>

      <div className="space-y-2">
        {loadingItems ? (
          <div className="text-xs text-slate-500">ലോഡ് ചെയ്യുന്നു...</div>
        ) : (
          items
            .filter(
              (x) =>
                x.section === activeSection &&
                (!currentSub || x.subSectionSlug === currentSub.slug)
            )
            .map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="flex items-center gap-3">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-14 w-20 rounded border object-cover"
                    />
                  ) : null}
                  <div>
                    <div className="font-medium">{item.title}</div>
                    <div className="text-xs text-slate-500">{item.createdAt}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="rounded border border-red-300 px-2.5 py-1 text-xs text-red-700"
                >
                  Delete
                </button>
              </div>
            ))
        )}
      </div>
    </div>
  );
}