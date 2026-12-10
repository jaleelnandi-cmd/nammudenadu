"use client";

import React, { useEffect, useState } from "react";
import {
  filterNoticesForContext,
  type ScrollingNoticeItem,
} from "@/lib/scrolling-notice";

export function ScrollingNoticeBanner({
  page,
  sectionSlug,
  subFolderSlug,
  initialNotices = [],
}: {
  page: "main" | "folder";
  sectionSlug?: string;
  subFolderSlug?: string;
  initialNotices?: ScrollingNoticeItem[];
}) {
  const [notices, setNotices] = useState<ScrollingNoticeItem[]>(initialNotices);
  const [hiddenOnceIds, setHiddenOnceIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    fetch("/api/notices", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.notices)) return;
        setNotices(data.notices as ScrollingNoticeItem[]);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const matched = filterNoticesForContext(notices, {
    page,
    sectionSlug,
    subFolderSlug,
  }).filter((n) => !(n.scrollMode === "once" && hiddenOnceIds[n.id]));

  if (matched.length === 0) return null;

  const marqueeCss = [
    "@keyframes nnScrollMarquee {",
    "  0% { transform: translateX(100%); }",
    "  100% { transform: translateX(-100%); }",
    "}",
    ".nn-marquee-continuous {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  padding-left: 100%;",
    "  animation: nnScrollMarquee 18s linear infinite;",
    "}",
    ".nn-marquee-once {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  padding-left: 100%;",
    "  animation: nnScrollMarquee 15s linear 1 forwards;",
    "}",
  ].join("\n");

  return (
    <div className="mb-3 space-y-1.5">
      <style>{marqueeCss}</style>
      {matched.map((item) => {
        const textClass =
          item.textTone === "black" ? "text-slate-950" : "text-blue-950";
        return (
          <div
            key={item.id}
            role="status"
            aria-live="polite"
            className="overflow-hidden rounded-xl border border-sky-300 bg-sky-50/95 px-3 py-2 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-extrabold text-blue-900">
                അറിയിപ്പ്
              </span>
              <div className="min-w-0 flex-1 overflow-hidden">
                <div
                  className={`text-sm font-extrabold leading-relaxed ${textClass} ${
                    item.scrollMode === "once"
                      ? "nn-marquee-once"
                      : "nn-marquee-continuous"
                  }`}
                  onAnimationEnd={() => {
                    if (item.scrollMode === "once") {
                      setHiddenOnceIds((prev) => ({ ...prev, [item.id]: true }));
                    }
                  }}
                >
                  {item.messageMl}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
