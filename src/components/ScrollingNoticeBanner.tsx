"use client";

import React, { useEffect, useState } from "react";
import {
  filterNoticesForContext,
  type ScrollingNoticeItem,
} from "@/lib/scrolling-notice";

export function ScrollingNoticeBanner({
  page = "main",
  sectionSlug,
  subFolderSlug,
  initialNotices = [],
}: {
  page?: "main" | "folder";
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
    const timer = window.setInterval(load, 10000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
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
    "@keyframes nnTopPopupSlide {",
    "  0% { transform: translateX(85%); }",
    "  100% { transform: translateX(-115%); }",
    "}",
    ".nn-top-popup-continuous {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  will-change: transform;",
    "  animation: nnTopPopupSlide 13s linear infinite;",
    "}",
    ".nn-top-popup-once {",
    "  display: inline-block;",
    "  white-space: nowrap;",
    "  will-change: transform;",
    "  animation: nnTopPopupSlide 11s linear 1 forwards;",
    "}",
  ].join("\n");

  return (
    <div className="fixed top-2 left-1/2 z-[9999] w-[min(96vw,780px)] -translate-x-1/2 space-y-1.5 pointer-events-none">
      <style>{marqueeCss}</style>
      {matched.map((item) => {
        const textClass =
          item.textTone === "black" ? "text-slate-950" : "text-blue-950";
        return (
          <div
            key={item.id}
            role="status"
            aria-live="polite"
            className="pointer-events-auto w-full overflow-hidden rounded-2xl border border-sky-400 bg-white/95 px-3 py-2 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded-lg border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-blue-900">
                അറിയിപ്പ്
              </span>
              <div className="min-w-0 flex-1 overflow-hidden">
                <div
                  className={`text-sm sm:text-base font-extrabold leading-snug ${textClass} ${
                    item.scrollMode === "once"
                      ? "nn-top-popup-once"
                      : "nn-top-popup-continuous"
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
