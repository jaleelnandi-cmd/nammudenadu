"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getSavedBookingIds } from "@/lib/client";

/** Home-screen shortcut that shows how many bookings are saved on this device. */
export function MyBookingsLink({ compact = false }: { compact?: boolean }) {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    setCount(getSavedBookingIds().length);
  }, []);

  if (compact) {
    return (
      <Link
        href="/my-bookings"
        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-left transition hover:bg-slate-100 active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-lg" aria-hidden="true">🧾</span>
          <span className="truncate text-xs font-bold text-slate-800">
            My Bookings · എന്റെ ബുക്കിംഗുകൾ
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {count ? (
            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">
              {count}
            </span>
          ) : null}
          <span className="text-sm text-slate-400" aria-hidden="true">›</span>
        </span>
      </Link>
    );
  }

  return (
    <Link
      href="/my-bookings"
      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition hover:bg-slate-50 active:bg-slate-100"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-2xl" aria-hidden="true">
        🧾
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900">My Bookings</span>
        <span className="block text-xs text-slate-500">
          Track your requests · see the accepted driver
        </span>
      </span>
      {count ? (
        <span className="rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white">
          {count}
        </span>
      ) : null}
      <span className="text-slate-400" aria-hidden="true">›</span>
    </Link>
  );
}
