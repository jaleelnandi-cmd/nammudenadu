"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type SplashConfig = {
  enabled: boolean;
  seconds: number;
  title: string;
  message: string;
  mediaUrl: string;
  mediaType: "none" | "image" | "video";
  updatedAt?: string;
};

export function IntroSplashOverlay() {
  const pathname = usePathname();
  const [config, setConfig] = useState<SplashConfig | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [visible, setVisible] = useState<boolean>(false);
  const [dismissedStamp, setDismissedStamp] = useState<string>("");

  useEffect(() => {
    let active = true;
    fetch("/api/intro-splash?t=" + Date.now(), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.config?.enabled) {
          if (active) setVisible(false);
          return;
        }
        const cfg: SplashConfig = d.config;
        const stamp = `${cfg.updatedAt || ""}:${cfg.mediaType}:${cfg.seconds}:${cfg.title}`;
        if (dismissedStamp && dismissedStamp === stamp) return;

        const rawSec = Number(cfg.seconds);
        const secs =
          Number.isFinite(rawSec) && rawSec >= 1 ? Math.min(Math.round(rawSec), 60) : 2;
        setConfig(cfg);
        setRemaining(secs);
        setVisible(true);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [pathname, dismissedStamp]);

  useEffect(() => {
    if (!visible || remaining <= 0) return;
    const t = setTimeout(() => {
      if (remaining <= 1) {
        if (config) {
          setDismissedStamp(`${config.updatedAt || ""}:${config.mediaType}:${config.seconds}:${config.title}`);
        }
        setVisible(false);
      } else {
        setRemaining((r) => r - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [visible, remaining, config]);

  if (!visible || !config || !config.enabled) return null;

  const closeSplash = () => {
    setDismissedStamp(`${config.updatedAt || ""}:${config.mediaType}:${config.seconds}:${config.title}`);
    setVisible(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white p-5 text-slate-900 shadow-2xl">
        <div className="flex items-center justify-between gap-2 pb-3">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
            Info · {remaining}s
          </span>
          <button
            type="button"
            onClick={closeSplash}
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-200"
          >
            Skip ×
          </button>
        </div>

        {config.mediaType === "video" && config.mediaUrl ? (
          <div className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-black">
            <video
              src={config.mediaUrl}
              autoPlay
              muted
              playsInline
              controls
              className="max-h-64 w-full object-contain"
            />
          </div>
        ) : null}

        {config.mediaType === "image" && config.mediaUrl ? (
          <div className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.mediaUrl}
              alt={config.title || "Announcement"}
              className="max-h-64 w-full object-contain"
            />
          </div>
        ) : null}

        {config.title ? (
          <h3 className="text-lg font-black text-slate-900">{config.title}</h3>
        ) : null}
        {config.message ? (
          <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700">
            {config.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}