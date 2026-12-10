"use client";

import React from "react";
import Link from "next/link";

export type CardEffectMode = "color-vanish" | "glass-shatter" | "off";

const STORAGE_KEY = "nammude_nadu_card_effect";

export function getCardEffectMode(): CardEffectMode {
  if (typeof window === "undefined") return "off";
  const v = window.localStorage.getItem(STORAGE_KEY);
  if (v === "glass-shatter" || v === "off" || v === "color-vanish") return v;
  return "off";
}

export function setCardEffectMode(mode: CardEffectMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, mode);
}

export function canRunCardMotion(): boolean {
  return false;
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
  // Direct page navigation without pop-up window overlay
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
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}