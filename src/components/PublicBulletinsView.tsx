"use client";
import React, { useState } from "react";
import type { BulletinItem, BulletinSectionMeta } from "@/lib/bulletins";

const SECTION_THEMES: Record<
  string,
  {
    card: string;
    headerBar: string;
    badge: string;
    activeChip: string;
    chip: string;
    accentText: string;
  }
> = {
  "notice-board": {
    card: "border-amber-200 bg-amber-50/60",
    headerBar: "bg-gradient-to-r from-amber-500 to-orange-500 text-white",
    badge: "bg-white/20 text-white",
    activeChip: "border-amber-600 bg-amber-600 text-white",
    chip: "border-amber-200 bg-white text-amber-950 hover:bg-amber-100/70",
    accentText: "text-amber-800",
  },
  "education-news": {
    card: "border-sky-200 bg-sky-50/60",
    headerBar: "bg-gradient-to-r from-sky-600 to-indigo-600 text-white",
    badge: "bg-white/20 text-white",
    activeChip: "border-sky-700 bg-sky-700 text-white",
    chip: "border-sky-200 bg-white text-sky-950 hover:bg-sky-100/70",
    accentText: "text-sky-800",
  },
  "job-vacancy": {
    card: "border-emerald-200 bg-emerald-50/60",
    headerBar: "bg-gradient-to-r from-emerald-600 to-teal-600 text-white",
    badge: "bg-white/20 text-white",
    activeChip: "border-emerald-700 bg-emerald-700 text-white",
    chip: "border-emerald-200 bg-white text-emerald-950 hover:bg-emerald-100/70",
    accentText: "text-emerald-800",
  },
};

const FALLBACK_THEME = {
  card: "border-slate-200 bg-slate-50/70",
  headerBar: "bg-gradient-to-r from-slate-800 to-slate-700 text-white",
  badge: "bg-white/20 text-white",
  activeChip: "border-slate-900 bg-slate-900 text-white",
  chip: "border-slate-200 bg-white text-slate-800 hover:bg-slate-100",
  accentText: "text-slate-800",
};

export default function PublicBulletinsView({
  section,
  items,
}: {
  section: BulletinSectionMeta;
  items: BulletinItem[];
}) {
  const [selectedSub, setSelectedSub] = useState<string>("all");
  const theme = SECTION_THEMES[section.slug] ?? FALLBACK_THEME;

  const filtered =
    selectedSub === "all"
      ? items
      : items.filter((item) => item.subSectionSlug === selectedSub);

  return (
    <section
      id={section.slug}
      className={`scroll-mt-20 overflow-hidden rounded-2xl border shadow-sm ${theme.card}`}
    >
      <header className={`flex items-center justify-between gap-3 px-4 py-3.5 ${theme.headerBar}`}>
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold leading-tight">{section.titleMl}</h2>
          <p className="text-xs opacity-90">{section.subtitleEn}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${theme.badge}`}>
          View Only
        </span>
      </header>

      <div className="space-y-4 p-4">
        {section.subSections.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setSelectedSub("all")}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                selectedSub === "all" ? theme.activeChip : theme.chip
              }`}
            >
              <div className="text-xs font-bold">എല്ലാം</div>
              <div className="text-[10px] opacity-80">All Items</div>
            </button>
            {section.subSections.map((sub) => (
              <button
                key={sub.slug}
                type="button"
                onClick={() => setSelectedSub(sub.slug)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  selectedSub === sub.slug ? theme.activeChip : theme.chip
                }`}
              >
                <div className="break-words text-xs font-bold leading-snug">{sub.titleMl}</div>
                <div className="text-[10px] opacity-80">{sub.subtitleEn}</div>
              </button>
            ))}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-5 text-center text-sm text-slate-600">
            നിലവിൽ അറിയിപ്പുകൾ ലഭ്യമല്ല.
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
              >
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.title} className="h-48 w-full object-cover" />
                ) : null}
                <div className="space-y-2 p-3">
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{item.createdAt}</span>
                    {item.externalUrl ? (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`font-semibold underline ${theme.accentText}`}
                      >
                        ലിങ്ക് തുറക്കുക
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}