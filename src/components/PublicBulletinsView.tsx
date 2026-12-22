"use client";
import React, { useEffect, useState } from "react";
import type { BulletinItem, BulletinSectionMeta } from "@/lib/bulletins";

const SECTION_THEMES: Record<
  string,
  {
    headerBar: string;
    cardBorder: string;
    pillActive: string;
    pillIdle: string;
    emptyBox: string;
  }
> = {
  "notice-board": {
    headerBar: "bg-amber-500 text-white",
    cardBorder: "border-amber-200 bg-amber-50/40",
    pillActive: "border-amber-600 bg-amber-600 text-white",
    pillIdle: "border-amber-200 bg-white text-amber-950 hover:bg-amber-50",
    emptyBox: "border-amber-200 bg-amber-50/50 text-amber-900",
  },
  "education-news": {
    headerBar: "bg-sky-600 text-white",
    cardBorder: "border-sky-200 bg-sky-50/40",
    pillActive: "border-sky-700 bg-sky-700 text-white",
    pillIdle: "border-sky-200 bg-white text-sky-950 hover:bg-sky-50",
    emptyBox: "border-sky-200 bg-sky-50/50 text-sky-900",
  },
  "job-vacancy": {
    headerBar: "bg-emerald-600 text-white",
    cardBorder: "border-emerald-200 bg-emerald-50/40",
    pillActive: "border-emerald-700 bg-emerald-700 text-white",
    pillIdle: "border-emerald-200 bg-white text-emerald-950 hover:bg-emerald-50",
    emptyBox: "border-emerald-200 bg-emerald-50/50 text-emerald-900",
  },
};

const FALLBACK_THEME = SECTION_THEMES["notice-board"];

export default function PublicBulletinsView({
  section,
  items,
}: {
  section: BulletinSectionMeta;
  items: BulletinItem[];
}) {
  const [selectedSub, setSelectedSub] = useState<string>("all");
  const [activeItem, setActiveItem] = useState<BulletinItem | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const theme = SECTION_THEMES[section.slug] ?? FALLBACK_THEME;

  useEffect(() => {
    setSelectedSub("all");
  }, [section.slug]);

  useEffect(() => {
    if (!activeItem) return;
    setZoom(1);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeItem]);

  const filtered =
    selectedSub === "all"
      ? items
      : items.filter((item) => item.subSectionSlug === selectedSub);

  return (
    <section
      id={section.slug}
      className={`overflow-hidden rounded-2xl border shadow-sm ${theme.cardBorder}`}
    >
      <header className={`flex items-center justify-between gap-3 px-4 py-3.5 ${theme.headerBar}`}>
        <div>
          <h2 className="break-words text-lg font-bold leading-tight">{section.titleMl}</h2>
          <p className="text-xs opacity-90">{section.subtitleEn}</p>
        </div>
        <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
          View Only
        </span>
      </header>

      <div className="space-y-4 p-4">
        {section.subSections.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSub("all")}
              className={`rounded-xl border px-3.5 py-2 text-left transition ${
                selectedSub === "all" ? theme.pillActive : theme.pillIdle
              }`}
            >
              <div className="text-xs font-bold">എല്ലാം</div>
              <div className="text-[10px] opacity-80">All Items ({items.length})</div>
            </button>

            {section.subSections.map((sub) => {
              const count = items.filter((i) => i.subSectionSlug === sub.slug).length;
              const isActive = selectedSub === sub.slug;
              return (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => setSelectedSub(sub.slug)}
                  className={`rounded-xl border px-3.5 py-2 text-left transition ${
                    isActive ? theme.pillActive : theme.pillIdle
                  }`}
                >
                  <div className="text-xs font-bold">{sub.titleMl}</div>
                  <div className="text-[10px] opacity-80">
                    {sub.subtitleEn} ({count})
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className={`rounded-xl border p-6 text-center text-sm ${theme.emptyBox}`}>
            നിലവിൽ അറിയിപ്പുകൾ ലഭ്യമല്ല.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {filtered.map((item) => (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveItem(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveItem(item);
                  }
                }}
                className="group cursor-pointer overflow-hidden rounded-xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {item.imageUrl ? (
                  <div className="relative bg-slate-100">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="max-h-64 w-full object-contain"
                    />
                    <span className="absolute bottom-2 right-2 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                      വലുതാക്കി കാണുക
                    </span>
                  </div>
                ) : null}

                <div className="space-y-1.5 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{item.createdAt}</span>
                    <span className="font-semibold text-slate-700 group-hover:underline">
                      Open →
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  {item.externalUrl ? (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-block text-xs font-semibold text-sky-700 underline"
                    >
                      ലിങ്ക് തുറക്കുക
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {activeItem ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {activeItem.title}
                </h3>
                <p className="text-[11px] text-slate-500">{activeItem.createdAt}</p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  className="rounded-lg border bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  -
                </button>
                <span className="min-w-11 text-center text-xs font-semibold text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                  className="rounded-lg border bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="ml-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white hover:bg-slate-800"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-900 p-3 sm:p-5">
              {activeItem.imageUrl ? (
                <div className="flex min-h-full items-center justify-center">
                  <img
                    src={activeItem.imageUrl}
                    alt={activeItem.title}
                    style={{
                      width: zoom === 1 ? "100%" : `${zoom * 100}%`,
                      maxWidth: zoom === 1 ? "100%" : "none",
                    }}
                    className="h-auto rounded-lg object-contain transition-all"
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-700">
                  ഫോട്ടോ ലഭ്യമല്ല.
                </div>
              )}
            </div>

            {activeItem.externalUrl ? (
              <div className="flex items-center justify-between border-t bg-slate-50 px-4 py-3">
                <span className="text-xs text-slate-600">ബന്ധപ്പെട്ട ലിങ്ക്:</span>
                <a
                  href={activeItem.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
                >
                  ലിങ്ക് തുറക്കുക →
                </a>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}