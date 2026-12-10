"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export type CardEffectMode = "color-vanish" | "glass-shatter" | "off";

const STORAGE_KEY = "nammude_nadu_card_effect";

export function getCardEffectMode(): CardEffectMode {
  if (typeof window === "undefined") return "color-vanish";
  const v = window.localStorage.getItem(STORAGE_KEY);
  if (v === "glass-shatter" || v === "off" || v === "color-vanish") return v;
  return "color-vanish";
}

export function setCardEffectMode(mode: CardEffectMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, mode);
}

export function canRunCardMotion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
  } catch {}
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
    deviceMemory?: number;
  };
  if (nav.connection && nav.connection.saveData) return false;
  const eff = nav.connection && nav.connection.effectiveType;
  if (eff === "slow-2g" || eff === "2g") return false;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return false;
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) return false;
  return true;
}

type LaunchPayload = {
  href: string;
  rect: DOMRect;
  title: string;
  tone: "blue" | "red";
};

export function CardTransitionHost() {
  const router = useRouter();
  const [job, setJob] = useState<LaunchPayload | null>(null);
  const [phase, setPhase] = useState<"idle" | "start" | "expand" | "vanish">("idle");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<LaunchPayload>;
      if (!custom.detail || !custom.detail.href) return;
      const mode = getCardEffectMode();
      if (mode === "off" || !canRunCardMotion()) {
        router.push(custom.detail.href);
        return;
      }
      setJob(custom.detail);
      setPhase("start");
    };
    window.addEventListener("nammude-card-launch", handler as EventListener);
    return () => window.removeEventListener("nammude-card-launch", handler as EventListener);
  }, [router]);

  useEffect(() => {
    if (!job) return;

    if (phase === "start") {
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          setPhase("expand");
        });
        return () => cancelAnimationFrame(raf2);
      });
      return () => cancelAnimationFrame(raf1);
    }

    if (phase !== "expand") return;

    const mode = getCardEffectMode();
    let navigated = false;
    const go = () => {
      if (navigated) return;
      navigated = true;
      router.push(job.href);
    };

    if (mode === "color-vanish") {
      const t1 = window.setTimeout(() => setPhase("vanish"), 220);
      const t2 = window.setTimeout(() => {
        go();
        setJob(null);
        setPhase("idle");
      }, 420);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    const tNav = window.setTimeout(go, 280);
    const canvas = canvasRef.current;
    if (!canvas) {
      const tDone = window.setTimeout(() => {
        setJob(null);
        setPhase("idle");
      }, 520);
      return () => {
        clearTimeout(tNav);
        clearTimeout(tDone);
      };
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      go();
      setJob(null);
      setPhase("idle");
      return;
    }

    const cols = 6;
    const rows = 7;
    const cw = width / cols;
    const ch = height / rows;
    const shards = Array.from({ length: cols * rows }, (_, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      return {
        x: c * cw,
        y: r * ch,
        w: cw,
        h: ch,
        vx: (c - cols / 2) * 1.5 + (Math.random() - 0.5) * 2,
        vy: -2 - Math.random() * 2.5,
        rot: 0,
        vRot: (Math.random() - 0.5) * 0.14,
        tint: job.tone === "red" ? "rgba(254, 202, 202, 0.92)" : "rgba(186, 230, 253, 0.92)",
      };
    });

    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      for (const s of shards) {
        s.vy += 0.68;
        s.x += s.vx;
        s.y += s.vy;
        s.rot += s.vRot;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 500);
        ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.tint;
        ctx.fillRect(-s.w / 2, -s.h / 2, s.w - 1, s.h - 1);
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-s.w / 2, -s.h / 2, s.w - 1, s.h - 1);
        ctx.restore();
      }
      if (elapsed < 500) {
        raf = requestAnimationFrame(step);
      } else {
        go();
        setJob(null);
        setPhase("idle");
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(tNav);
    };
  }, [job, phase, router]);

  if (!job) return null;
  const mode = getCardEffectMode();
  if (mode === "glass-shatter") {
    return (
      <div className="pointer-events-none fixed inset-0 z-50">
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
    );
  }

  const expanded = phase === "expand" || phase === "vanish";
  const toneBg =
    job.tone === "red"
      ? phase === "vanish"
        ? "bg-rose-600/95"
        : phase === "expand"
          ? "bg-rose-300/95"
          : "bg-rose-100/95"
      : phase === "vanish"
        ? "bg-emerald-600/95"
        : phase === "expand"
          ? "bg-sky-200/95"
          : "bg-white/95";

  return (
    <div
      className={
        "pointer-events-none fixed z-50 flex items-center justify-center border border-emerald-500 shadow-lg transition-all duration-300 ease-out " +
        toneBg +
        (phase === "vanish" ? " opacity-0 scale-105" : " opacity-100")
      }
      style={
        expanded
          ? { top: 0, left: 0, width: "100vw", height: "100vh", borderRadius: 0 }
          : {
              top: job.rect.top,
              left: job.rect.left,
              width: job.rect.width,
              height: job.rect.height,
              borderRadius: "1rem",
            }
      }
    >
      <span className="px-4 text-center text-lg font-extrabold tracking-tight text-slate-900">
        {job.title}
      </span>
    </div>
  );
}

export function triggerCardLaunch(
  e: React.MouseEvent<HTMLElement>,
  href: string,
  title: string,
  tone: "blue" | "red" = "blue",
) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  const mode = getCardEffectMode();
  if (mode === "off" || !canRunCardMotion()) return;
  e.preventDefault();
  const rect = e.currentTarget.getBoundingClientRect();
  window.dispatchEvent(
    new CustomEvent<LaunchPayload>("nammude-card-launch", {
      detail: { href, rect, title, tone },
    }),
  );
}

export function CardLaunchLink({
  href,
  title,
  tone = "blue",
  className,
  children,
}: {
  href: string;
  title: string;
  tone?: "blue" | "red";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => triggerCardLaunch(e, href, title, tone)}
    >
      {children}
    </Link>
  );
}