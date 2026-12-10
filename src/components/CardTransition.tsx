"use client";

import React from "react";
import Link from "next/link";

export type CardEffectMode = "fast-move" | "off";

const STORAGE_KEY = "nammude_nadu_card_effect";

export function getCardEffectMode(): CardEffectMode {
  if (typeof window === "undefined") return "fast-move";
  const v = window.localStorage.getItem(STORAGE_KEY);
  if (v === "off") return "off";
  return "fast-move";
}

export function setCardEffectMode(mode: CardEffectMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, mode === "off" ? "off" : "fast-move");
}

export function canRunCardMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (getCardEffectMode() === "off") return false;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return true;
}

export function CardTransitionHost() {
  return null;
}

export function triggerCardLaunch(
  _e: React.MouseEvent<HTMLElement>,
  _href: string,
  _title: string,
  _tone: "blue" | "red" = "blue",
) {
  // Fast direct navigation without popup overlays or heavy animations
}

export function CardLaunchLink({
  href,
  title: _title,
  tone: _tone = "blue",
  className,
  children,
}: {
  href: string;
  title?: string;
  tone?: "blue" | "red";
  className?: string;
  children: React.ReactNode;
}) {
  const motionClass = canRunCardMotion()
    ? "transition-transform duration-100 ease-out active:scale-[0.98] active:translate-y-[1px]"
    : "";
  const mergedClass = [className, motionClass].filter(Boolean).join(" ");
  return (
    <Link href={href} prefetch={true} className={mergedClass || undefined}>
      {children}
    </Link>
  );
}
