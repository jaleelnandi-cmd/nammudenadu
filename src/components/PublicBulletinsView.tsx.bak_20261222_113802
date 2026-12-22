"use client";
import React, { useState } from "react";
import type { BulletinItem, BulletinSectionMeta } from "@/lib/bulletins";

export default function PublicBulletinsView({
  section,
  items,
}: {
  section: BulletinSectionMeta;
  items: BulletinItem[];
}) {
  const [selectedSub, setSelectedSub] = useState<string>("all");

  const filtered =
    selectedSub === "all"
      ? items
      : items.filter((item) => item.subSectionSlug === selectedSub);

  return (
    <section className="space-y-4">
      <header className="border-b pb-2">
        <h1 className="text-xl font-bold">{section.titleMl}</h1>
        <p className="text-xs text-slate-500">{section.subtitleEn} · View Only</p>
      </header>

      {section.subSections.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedSub("all")}
            className={`rounded-full border px-3 py-1 text-xs ${
              selectedSub === "all" ? "bg-slate-900 text-white" : "bg-white text-slate-700"
            }`}
          >
            എല്ലാം
          </button>
          {section.subSections.map((sub) => (
            <button
              key={sub.slug}
              type="button"
              onClick={() => setSelectedSub(sub.slug)}
              className={`rounded-full border px-3 py-1 text-xs ${
                selectedSub === sub.slug ? "bg-slate-900 text-white" : "bg-white text-slate-700"
              }`}
            >
              {sub.titleMl}
            </button>
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500">നിലവിൽ അറിയിപ്പുകൾ ലഭ്യമല്ല.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((item) => (
            <article key={item.id} className="overflow-hidden rounded-xl border bg-white">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.title} className="h-48 w-full object-cover" />
              ) : null}
              <div className="space-y-2 p-3">
                <h2 className="font-semibold">{item.title}</h2>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{item.createdAt}</span>
                  {item.externalUrl ? (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-blue-700 underline"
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
    </section>
  );
}