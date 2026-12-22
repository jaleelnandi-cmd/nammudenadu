"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import PublicBulletinsView from "@/components/PublicBulletinsView";
import {
  DEFAULT_BULLETIN_SECTIONS,
  type BulletinItem,
  type BulletinKind,
} from "@/lib/bulletins";

const TAB_STYLES: Record<
  BulletinKind,
  { active: string; inactive: string }
> = {
  "notice-board": {
    active: "border-amber-600 bg-amber-500 text-white shadow-sm",
    inactive: "border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100",
  },
  "education-news": {
    active: "border-sky-700 bg-sky-600 text-white shadow-sm",
    inactive: "border-sky-200 bg-sky-50/70 text-sky-950 hover:bg-sky-100",
  },
  "job-vacancy": {
    active: "border-emerald-700 bg-emerald-600 text-white shadow-sm",
    inactive: "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100",
  },
};

function parseKind(raw: string | null | undefined): BulletinKind {
  if (raw === "notice-board" || raw === "education-news" || raw === "job-vacancy") {
    return raw;
  }
  return "notice-board";
}

export default function BulletinsPageClient({
  initialSection,
  items = [],
}: {
  initialSection?: string;
  items?: BulletinItem[];
}) {
  const [activeKind, setActiveKind] = useState<BulletinKind>(() => parseKind(initialSection));

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash) {
        setActiveKind(parseKind(hash));
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  function selectSection(slug: BulletinKind) {
    setActiveKind(slug);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/bulletins#${slug}`);
    }
  }

  const currentSection =
    DEFAULT_BULLETIN_SECTIONS.find((s) => s.slug === activeKind) ??
    DEFAULT_BULLETIN_SECTIONS[0];

  const sectionItems = items.filter((item) => item.section === currentSection.slug);

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900">അറിയിപ്പുകൾ &amp; ഒഴിവുകൾ</h1>
          <p className="text-xs text-slate-500">ഓരോ സെക്ഷനും വെവ്വേറെ തുറക്കാം · View Only</p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
        >
          <span>←</span>
          <span>Home</span>
        </Link>
      </div>

      <nav className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" aria-label="Bulletin sections">
        {DEFAULT_BULLETIN_SECTIONS.map((sec) => {
          const isActive = sec.slug === currentSection.slug;
          const style = TAB_STYLES[sec.slug];
          return (
            <button
              key={sec.slug}
              type="button"
              onClick={() => selectSection(sec.slug)}
              className={`rounded-2xl border px-4 py-3 text-left transition ${
                isActive ? style.active : style.inactive
              }`}
            >
              <div className="text-sm font-bold leading-snug">{sec.titleMl}</div>
              <div className="mt-0.5 text-[11px] opacity-85">{sec.subtitleEn}</div>
            </button>
          );
        })}
      </nav>

      <PublicBulletinsView section={currentSection} items={sectionItems} />
    </main>
  );
}