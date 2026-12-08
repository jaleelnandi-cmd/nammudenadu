import { GlobalHomeSearch } from "@/components/GlobalHomeSearch";
import Link from "next/link";
import { and, eq, or, sql } from "drizzle-orm";

import { SiteFooter } from "@/components/SiteFooter";
import { TownBar } from "@/components/TownSelector";
import { db } from "@/db";
import { directoryListings, directorySections, drivers, towns } from "@/db/schema";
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
 * - Features custom Nammude Naadu emblem banner & light Indian tricolor background.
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
  const dbSectionsRows = await db
    .select()
    .from(directorySections)
    .where(eq(directorySections.isActive, true))
    .catch(() => []);

  const countByCat = new Map<string, number>();
  for (const r of globalCounts) {
    countByCat.set(r.category, r.cnt);
  }
  countByCat.set("shop", shopCountRow[0]?.cnt ?? 0);

  const totalDriversCount = driverCountRow?.cnt ?? 0;

  const normSlug = (v: string) => v.toLowerCase().replace(/[-_]+/g, "_");
  const dbSectionMap = new Map<string, (typeof dbSectionsRows)[number]>();
  for (const s of dbSectionsRows) {
    dbSectionMap.set(normSlug(s.slug), s);
  }
  const baseShopSec = TOWN_DIRECTORY_SECTIONS[0];
  const shopDb = dbSectionMap.get("shop");
  const resolvedShopSec = baseShopSec
    ? {
        ...baseShopSec,
        title: shopDb?.title || baseShopSec.title,
        malayalam: shopDb?.titleMl || baseShopSec.malayalam,
        emoji: shopDb?.emoji || baseShopSec.emoji,
      }
    : null;
  const resolvedGlobalSections = GLOBAL_DIRECTORY_SECTIONS.map((sec) => {
    const ov = dbSectionMap.get(normSlug(sec.slug));
    if (!ov) return sec;
    return {
      ...sec,
      title: ov.title || sec.title,
      shortTitle: ov.title || sec.shortTitle,
      malayalam: ov.titleMl || sec.malayalam,
      shortMl: ov.titleMl || sec.shortMl,
      emoji: ov.emoji || sec.emoji,
    };
  });
  const shopTotal = resolvedShopSec
    ? resolvedShopSec.categories.reduce((acc: number, c: string) => acc + (countByCat.get(c) ?? 0), 0)
    : 0;  const townParam = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-white sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-200">
      {/* Light Indian Flag Watercolor Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat opacity-25"
        style={{ backgroundImage: "url('/publictricolor-bg.png.png')" }}
      />
      {/* Soft white overlay so text and cards stay crisp and readable */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/40 via-white/65 to-white/75"
      />

      {/* Custom Nammude Naadu Banner Header */}
      <header className="relative z-10 w-full overflow-hidden border-b border-sky-200/80 bg-[#d8eeff] sm:rounded-t-3xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/publiclogo-banner.png.png"
          alt={`${APP_NAME} · ${APP_NAME_EN}`}
          className="block h-auto w-full object-cover"
        />
        <span className="absolute left-3 top-1.5.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-blue-950 shadow-sm ring-1 ring-blue-200/80 backdrop-blur-sm">
          Namaskaram 🙏
        </span>
      </header>

      <main className="relative z-10 flex-1 px-3.5 pb-6 pt-3">
      <GlobalHomeSearch />
        {/* Compact Town Selector */}
        <div className="space-y-2">
          <TownBar
            towns={townList}
            selectedTown={selectedTown}
            hasExplicitSelection={hasExplicitSelection}
            promptOnFirstVisit
            compact
          />
        </div>

        {/* Town-Specific Section: Compact 2-column row (നാട്ടുവണ്ടി + കടകൾ & വ്യാപാരങ്ങൾ) */}
        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            📍 {selectedTown ? `${selectedTown.name} Services` : "Town Services"}
          </h2>
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shadow-2xs ring-1 ring-emerald-200">
            Town-specific
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5.5">
          {/* Card 1: നാട്ടുവണ്ടി */}
          <Link
            href={`/nattu-vandi${townParam}`}
            className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 p-1.5 text-white shadow-sm transition hover:brightness-105 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/auto.png"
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
          {resolvedShopSec ? (
            <Link
              href={`${resolvedShopSec.href}${townParam}`}
              className="group flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white/90 p-1.5 text-slate-900 shadow-sm backdrop-blur-[2px] transition hover:border-emerald-300 active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${resolvedShopSec.gradient} text-xl text-white shadow-sm`}
                >
                  {resolvedShopSec.emoji}
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {shopTotal} {shopTotal === 1 ? "shop" : "shops"}
                </span>
              </div>
              <div className="mt-2">
                <span className="block text-sm font-extrabold leading-snug text-slate-900">
                  {resolvedShopSec.malayalam}
                </span>
                <span className="block text-[11px] font-semibold text-slate-600">
                  {resolvedShopSec.title}
                </span>
              </div>
            </Link>
          ) : null}
        </div>

        {/* Common Across All Towns */}
        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            🌐 Common Across All Towns
          </h2>
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-sky-800 shadow-2xs ring-1 ring-sky-200">
            All towns
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {resolvedGlobalSections.map((sec) => {
            const total = sec.categories.reduce(
              (acc, c) => acc + (countByCat.get(c) ?? 0),
              0,
            );
            const href = selectedTown ? `${sec.href}${townParam}` : sec.href;

            return (
              <Link
                key={sec.slug}
                href={href}
                className="group flex flex-col items-center justify-between rounded-2xl border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center shadow-sm backdrop-blur-[2px] transition hover:border-emerald-300 hover:bg-white active:scale-[0.98]"
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex h-10 min-w-10 max-w-full flex-nowrap items-center justify-center gap-0.5 whitespace-nowrap rounded-xl bg-gradient-to-br ${sec.gradient} px-2 text-lg leading-none text-white shadow-sm`}
                >
                  {sec.emoji}
                </span>
                <div className="mt-1.5 min-w-0 w-full">
                  <span className="block break-words leading-tight text-xs font-extrabold leading-tight text-slate-900">
                    {sec.shortMl}
                  </span>
                  <span className="block break-words leading-tight text-[10px] font-semibold text-slate-600">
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
      </main>

      <div className="relative z-10">
        <SiteFooter showAdmin />
      </div>
    </div>
  );
}