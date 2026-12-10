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
    const load = () => {
      fetch("/api/notices?t=" + String(Date.now()), { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.notices)) return;
          setNotices(data.notices as ScrollingNoticeItem[]);
        })
        .catch(() => null);
    };
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const matched = filterNoticesForContext(notices, {
    page,
    sectionSlug,
    subFolderSlug,
  }).filter((n) => !(n.scrollMode === "once" && hiddenOnceIds[n.id]));

  if (matched.length === 0) return null;

  const marqueeCss = [
    "@keyframes nnNoticeSlide {",
    "  0% { transform: translateX(85%); }",
    "  100% { transform: translateX(-110%); }",
    "}",
    ".nn-notice-track-continuous {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  will-change: transform;",
    "  animation: nnNoticeSlide 14s linear infinite;",
    "}",
    ".nn-notice-track-once {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  will-change: transform;",
    "  animation: nnNoticeSlide 12s linear 1 forwards;",
    "}",
  ].join("\n");

  return (
    <section aria-label="Scrolling Malayalam Notice" className="my-2.5 space-y-1.5">
      <style>{marqueeCss}</style>
      {matched.map((item) => {
        const textClass =
          item.textTone === "black" ? "text-slate-950" : "text-blue-950";
        return (
          <div
            key={item.id}
            role="status"
            aria-live="polite"
            className="w-full overflow-hidden rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-extrabold text-blue-900">
                അറിയിപ്പ്
              </span>
              <div className="min-w-0 flex-1 overflow-hidden">
                <div
                  className={`text-sm sm:text-base font-extrabold leading-snug ${textClass} ${
                    item.scrollMode === "once"
                      ? "nn-notice-track-once"
                      : "nn-notice-track-continuous"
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
    </section>
  );
}
