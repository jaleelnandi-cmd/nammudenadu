import Link from "next/link";
import { and, eq, or, sql } from "drizzle-orm";

import { MyBookingsLink } from "@/components/MyBookingsLink";
import { SiteFooter } from "@/components/SiteFooter";
import { TownBar } from "@/components/TownSelector";
import { db } from "@/db";
import { directoryListings, drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import {
  APP_NAME,
  APP_NAME_EN,
  VEHICLE_HUB_NAME,
  VEHICLE_HUB_NAME_EN,
} from "@/lib/config";
import {
  GLOBAL_DIRECTORY_SECTIONS,
  TOWN_DIRECTORY_SECTIONS,
} from "@/lib/directory";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

/**
 * Compact Community Hub Home Screen ("നമ്മുടെ നാട്" / Nammude Nadu)
 *  - Fits Town Selector, Town-Specific Cards (നാട്ടുവണ്ടി & കടകൾ & വ്യാപാരങ്ങൾ),
 *    and all 6 Common Categories (3-column compact grid) comfortably on a mobile screen.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded().catch((err) => console.error("[seed]", err));
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const {
    towns: townList,
    selectedTown,
    hasExplicitSelection,
  } = await resolveServerTown(queryTown);

  // Town-specific counts (Shop + Vehicles)
  const shopConditions = [
    eq(directoryListings.isActive, true),
    eq(directoryListings.category, "shop"),
  ];
  if (selectedTown) {
    shopConditions.push(eq(directoryListings.townId, selectedTown.id));
  } else {
    shopConditions.push(
      or(eq(towns.isActive, true), eq(directoryListings.isGlobal, true))!,
    );
  }

  const driverConditions = [eq(drivers.isActive, true)];
  if (selectedTown) {
    driverConditions.push(eq(drivers.townId, selectedTown.id));
  }

  // Global/Common counts (across ALL towns regardless of selected town)
  const globalCountsPromise = db
    .select({
      category: directoryListings.category,
      cnt: sql<number>`count(*)::int`,
    })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.isActive, true),
        sql`${directoryListings.category} in ('government', 'school', 'emergency', 'hospital', 'hotel', 'service')`,
      ),
    )
    .groupBy(directoryListings.category);

  const [shopCountRow, globalCounts, [driverCountRow]] = await Promise.all([
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(directoryListings)
      .leftJoin(towns, eq(directoryListings.townId, towns.id))
      .where(and(...shopConditions)),
    globalCountsPromise,
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(drivers)
      .where(and(...driverConditions)),
  ]);

  const countByCat = new Map<string, number>();
  for (const r of globalCounts) {
    countByCat.set(r.category, r.cnt);
  }
  countByCat.set("shop", shopCountRow[0]?.cnt ?? 0);

  const totalDriversCount = driverCountRow?.cnt ?? 0;
  const shopSec = TOWN_DIRECTORY_SECTIONS[0];
  const shopTotal = shopSec
    ? shopSec.categories.reduce((acc, c) => acc + (countByCat.get(c) ?? 0), 0)
    : 0;
  const townParam = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-200">
      {/* Compact Hero */}
      <header
        className="relative flex min-h-[164px] flex-col justify-between overflow-hidden bg-[#0e3f60] bg-cover bg-center px-4 pb-3.5 pt-3.5 text-white sm:rounded-t-3xl"
        style={{ backgroundImage: "url('/images/hero-bg.png')" }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/15 to-emerald-950/90" />

        <div className="relative flex items-center justify-between gap-2">
          <span className="rounded-full bg-slate-950/45 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-emerald-100 ring-1 ring-white/20 backdrop-blur-sm">
            Namaskaram 🙏
          </span>
          <Link
            href="/driver"
            className="rounded-full bg-slate-950/55 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-white/30 backdrop-blur-sm hover:bg-slate-950/75"
          >
            Driver Portal →
          </Link>
        </div>

        <div className="relative mt-6 flex flex-col items-center text-center">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {APP_NAME}
          </h1>
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            {APP_NAME_EN}
          </p>
        </div>
      </header>

      <main className="flex-1 px-3.5 pb-6 pt-3">
        {/* Compact Town Selector & Quick My Bookings */}
        <div className="space-y-2">
          <TownBar
            towns={townList}
            selectedTown={selectedTown}
            hasExplicitSelection={hasExplicitSelection}
            promptOnFirstVisit
            compact
          />
          <MyBookingsLink compact />
        </div>

        {/* Town-Specific Section: Compact 2-column row (നാട്ടുവണ്ടി + കടകൾ & വ്യാപാരങ്ങൾ) */}
        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
            📍 {selectedTown ? `${selectedTown.name} Services` : "Town Services"}
          </h2>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            Town-specific
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {/* Card 1: നാട്ടുവണ്ടി */}
          <Link
            href={`/nattu-vandi${townParam}`}
            className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 p-3 text-white shadow-sm transition hover:brightness-105 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/vehicles/auto.png"
                  alt=""
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                {totalDriversCount} {totalDriversCount === 1 ? "driver" : "drivers"}
              </span>
            </div>
            <div className="mt-2">
              <span className="block text-base font-extrabold leading-tight">
                {VEHICLE_HUB_NAME}
              </span>
              <span className="block text-[11px] font-medium text-emerald-50">
                {VEHICLE_HUB_NAME_EN} · Vehicles
              </span>
            </div>
          </Link>

          {/* Card 2: കടകൾ & വ്യാപാരങ്ങൾ */}
          {shopSec ? (
            <Link
              href={`${shopSec.href}${townParam}`}
              className="group flex flex-col justify-between rounded-2xl border border-emerald-200 bg-gradient-to-br from-white to-emerald-50/70 p-3 text-slate-900 shadow-sm transition hover:border-emerald-300 active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${shopSec.gradient} text-xl text-white shadow-sm`}
                >
                  {shopSec.emoji}
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {shopTotal} {shopTotal === 1 ? "shop" : "shops"}
                </span>
              </div>
              <div className="mt-2">
                <span className="block truncate text-sm font-extrabold leading-tight text-slate-900">
                  {shopSec.malayalam}
                </span>
                <span className="block text-[11px] font-semibold text-slate-600">
                  {shopSec.title}
                </span>
              </div>
            </Link>
          ) : null}
        </div>

        {/* Common Across All Towns: Compact 3-column × 2-row Grid */}
        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
            🌐 Common Across All Towns
          </h2>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 ring-1 ring-sky-200">
            All towns
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {GLOBAL_DIRECTORY_SECTIONS.map((sec) => {
            const total = sec.categories.reduce(
              (acc, c) => acc + (countByCat.get(c) ?? 0),
              0,
            );
            const href = selectedTown ? `${sec.href}${townParam}` : sec.href;

            return (
              <Link
                key={sec.slug}
                href={href}
                className="group flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white px-2 py-2.5 text-center shadow-sm transition hover:border-emerald-300 hover:bg-blue-50/40 active:scale-[0.98]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${sec.gradient} text-xl text-white shadow-sm`}
                >
                  {sec.emoji}
                </span>
                <div className="mt-1.5 min-w-0 w-full">
                  <span className="block truncate text-xs font-extrabold leading-tight text-slate-900">
                    {sec.shortMl}
                  </span>
                  <span className="block truncate text-[10px] font-semibold text-slate-600">
                    {sec.shortTitle}
                  </span>
                </div>
                <span className="mt-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  {total}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Compact Driver Portal Link */}
        <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
          <span className="text-xs font-semibold text-slate-700">
            Are you a driver?
          </span>
          <Link
            href="/driver"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            Driver Portal →
          </Link>
        </div>
      </main>

      <SiteFooter showAdmin />
    </div>
  );
}
