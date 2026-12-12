import { ScrollingNoticeBanner } from "@/components/ScrollingNoticeBanner";
import { CardLaunchLink, CardTransitionHost } from "@/components/CardTransition";
﻿import Link from "next/link";
import { and, eq, or, sql } from "drizzle-orm";

import { GlobalHomeSearch } from "@/components/GlobalHomeSearch";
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

const BUILTIN_SLUGS = new Set([
  "shop",
  "shops",
  "service",
  "services",
  "government",
  "emergency",
  "hospital",
  "hospitals",
  "hotel",
  "hotels",
  "representatives",
  "home_products",
  "institutions_finance",
  "places_of_worship",
  "places-of-worship",
  "entertainment",
  "palliative_care",
  "palliative-care",
]);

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

  const [shopCountRow, allActiveCategoryCounts, [driverCountRow], dbSectionsRows] =
    await Promise.all([
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(directoryListings)
        .leftJoin(towns, eq(directoryListings.townId, towns.id))
        .where(and(...shopConditions)),
      db
        .select({
          category: directoryListings.category,
          cnt: sql<number>`count(*)::int`,
        })
        .from(directoryListings)
        .where(eq(directoryListings.isActive, true))
        .groupBy(directoryListings.category),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(drivers)
        .where(and(...driverConditions)),
      db
        .select()
        .from(directorySections)
        .where(eq(directorySections.isActive, true))
        .catch(() => []),
    ]);

  const countByCat = new Map<string, number>();
  for (const r of allActiveCategoryCounts) {
    const key = r.category.toLowerCase().replace(/[-_]+/g, "_");
    countByCat.set(key, (countByCat.get(key) ?? 0) + r.cnt);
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

  const customMainSections = dbSectionsRows
    .filter((s) => !s.parentSlug && !BUILTIN_SLUGS.has(normSlug(s.slug)))
    .map((s) => ({
      slug: s.slug,
      href: `/directory/${s.slug}`,
      title: s.title,
      shortTitle: s.title,
      malayalam: s.titleMl,
      shortMl: s.titleMl,
      subtitle: s.titleMl,
      emoji: s.emoji || "📌",
      gradient: s.isTownSpecific
        ? "from-emerald-500 to-teal-700"
        : "from-sky-500 to-blue-700",
      scope: s.isTownSpecific ? ("town" as const) : ("global" as const),
      categories: [normSlug(s.slug)],
    }));

  const resolvedGlobalSections = [
    ...GLOBAL_DIRECTORY_SECTIONS.map((sec) => {
      const ov = dbSectionMap.get(normSlug(sec.slug));
      if (!ov) return sec;
      return {
        ...sec,
        title: ov.title || sec.title,
        shortTitle: ov.title || sec.shortTitle,
        malayalam: (["school"].includes(sec.slug) ? "വിദ്യാഭ്യാസം" : (ov.titleMl || sec.malayalam)),
        shortMl: (["school"].includes(sec.slug) ? "വിദ്യാഭ്യാസം" : (ov.titleMl || sec.shortMl)),
        emoji: ov.emoji || sec.emoji,
      };
    }),
    ...customMainSections,
  ];

  const shopTotal = resolvedShopSec
    ? resolvedShopSec.categories.reduce(
        (acc: number, c: string) => acc + (countByCat.get(normSlug(c)) ?? 0),
        0,
      )
    : 0;

  const townParam = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";
      <CardTransitionHost />

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-white sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-200">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat opacity-25"
        style={{ backgroundImage: "url('/publictricolor-bg.png.png')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/40 via-white/65 to-white/75"
      />

      <header className="relative z-10 w-full overflow-hidden border-b border-sky-200/80 bg-[#d8eeff] sm:rounded-t-3xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/publiclogo-banner.png.png"
          alt={`${APP_NAME} · ${APP_NAME_EN}`}
          className="block h-auto w-full object-cover"
        />
        <span className="absolute left-3 top-2.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-blue-950 shadow-sm ring-1 ring-blue-200/80 backdrop-blur-sm">
          Namaskaram 🙏
        </span>
      </header>

      <main className="relative z-10 flex-1 px-3.5 pb-6 pt-3">
        <ScrollingNoticeBanner page="main" />
        <GlobalHomeSearch />
        <div className="space-y-2">
          <TownBar
            towns={townList}
            selectedTown={selectedTown}
            hasExplicitSelection={hasExplicitSelection}
            promptOnFirstVisit
            compact
          />
        </div>

        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            📍 {selectedTown ? `${selectedTown.name} Services` : "Town Services"}
          </h2>
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shadow-2xs ring-1 ring-emerald-200">
            Town-specific
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <CardLaunchLink
            href={`/nattu-vandi${townParam}`} title="നാട്ടുവണ്ടി" tone="blue"
            className="group flex flex-col justify-between rounded-2xl border border-emerald-300 bg-emerald-50/95 p-2.5 text-slate-900 shadow-sm backdrop-blur-[2px] transition duration-150 hover:border-emerald-700 hover:bg-emerald-200 focus-visible:border-emerald-800 focus-visible:bg-emerald-200 active:border-2 active:border-emerald-900 active:bg-emerald-300 active:scale-[0.97] dark:border-emerald-700/80 dark:bg-emerald-950/90 dark:text-slate-100 dark:hover:border-emerald-400 dark:hover:bg-emerald-900 dark:active:border-2 dark:active:border-emerald-300 dark:active:bg-emerald-800"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-xs dark:bg-emerald-900/90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/auto.png"
                  alt=""
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <span className="rounded-full bg-emerald-200/90 px-2 py-0.5 text-[10px] font-bold text-emerald-950 group-hover:bg-emerald-700 group-hover:text-white group-active:bg-emerald-800 group-active:text-white dark:bg-emerald-900 dark:text-emerald-100 dark:group-hover:bg-emerald-400 dark:group-hover:text-slate-950">
                {totalDriversCount} {totalDriversCount === 1 ? "driver" : "drivers"}
              </span>
            </div>
            <div className="mt-2">
              <span className="block text-sm font-extrabold leading-snug text-slate-900 group-active:text-emerald-950 dark:text-white dark:group-active:text-emerald-100">
                {VEHICLE_HUB_NAME}
              </span>
              <span className="block text-[11px] font-semibold text-slate-700 group-active:text-emerald-900 dark:text-emerald-200/80">
                {VEHICLE_HUB_NAME_EN} · Vehicles
              </span>
            </div>
          </CardLaunchLink>

          {resolvedShopSec ? (
            <Link
              href={`${resolvedShopSec.href}${townParam}`}
              className="group flex flex-col justify-between rounded-2xl border border-teal-300 bg-teal-50/95 p-2.5 text-slate-900 shadow-sm backdrop-blur-[2px] transition duration-150 hover:border-teal-700 hover:bg-teal-200 focus-visible:border-teal-800 focus-visible:bg-teal-200 active:border-2 active:border-teal-900 active:bg-teal-300 active:scale-[0.97] dark:border-teal-700/80 dark:bg-teal-950/90 dark:text-slate-100 dark:hover:border-teal-400 dark:hover:bg-teal-900 dark:active:border-2 dark:active:border-teal-300 dark:active:bg-teal-800"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${resolvedShopSec.gradient} text-xl text-slate-900 shadow-sm`}
                >
                  {resolvedShopSec.emoji}
                </span>
                <span className="rounded-full bg-teal-200/90 px-2 py-0.5 text-[10px] font-bold text-teal-950 group-hover:bg-teal-700 group-hover:text-white group-active:bg-teal-800 group-active:text-white dark:bg-teal-900 dark:text-teal-100 dark:group-hover:bg-teal-400 dark:group-hover:text-slate-950">
                  {shopTotal} {shopTotal === 1 ? "shop" : "shops"}
                </span>
              </div>
              <div className="mt-2">
                <span className="block text-sm font-extrabold leading-snug text-slate-900 group-active:text-teal-950 dark:text-white dark:group-active:text-teal-100">
                  {resolvedShopSec.malayalam}
                </span>
                <span className="block text-[11px] font-semibold text-slate-700 group-active:text-teal-900 dark:text-teal-200/80">
                  {resolvedShopSec.title}
                </span>
              </div>
            </Link>
          ) : null}
        </div>

        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-300">
            🌐 Common Across All Towns
          </h2>
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-sky-800 shadow-2xs ring-1 ring-sky-200 dark:bg-slate-800 dark:text-sky-300 dark:ring-sky-700">
            All towns
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {resolvedGlobalSections.map((sec, idx) => {
            const total = sec.categories.reduce(
              (acc, c) => acc + (countByCat.get(normSlug(c)) ?? 0),
              0,
            );
            const href = selectedTown ? `${sec.href}${townParam}` : sec.href;

            const rowThemes = [
              "border-sky-300 bg-sky-50/95 hover:border-sky-700 hover:bg-sky-200 focus-visible:border-sky-800 focus-visible:bg-sky-200 active:border-2 active:border-sky-900 active:bg-sky-300 dark:border-sky-700/80 dark:bg-sky-950/90 dark:hover:border-sky-400 dark:hover:bg-sky-900 dark:active:border-2 dark:active:border-sky-300 dark:active:bg-sky-800",
              "border-amber-300 bg-amber-50/95 hover:border-amber-700 hover:bg-amber-200 focus-visible:border-amber-800 focus-visible:bg-amber-200 active:border-2 active:border-amber-900 active:bg-amber-300 dark:border-amber-700/80 dark:bg-amber-950/90 dark:hover:border-amber-400 dark:hover:bg-amber-900 dark:active:border-2 dark:active:border-amber-300 dark:active:bg-amber-800",
              "border-violet-300 bg-violet-50/95 hover:border-violet-700 hover:bg-violet-200 focus-visible:border-violet-800 focus-visible:bg-violet-200 active:border-2 active:border-violet-900 active:bg-violet-300 dark:border-violet-700/80 dark:bg-violet-950/90 dark:hover:border-violet-400 dark:hover:bg-violet-900 dark:active:border-2 dark:active:border-violet-300 dark:active:bg-violet-800",
              "border-rose-300 bg-rose-50/95 hover:border-rose-700 hover:bg-rose-200 focus-visible:border-rose-800 focus-visible:bg-rose-200 active:border-2 active:border-rose-900 active:bg-rose-300 dark:border-rose-700/80 dark:bg-rose-950/90 dark:hover:border-rose-400 dark:hover:bg-rose-900 dark:active:border-2 dark:active:border-rose-300 dark:active:bg-rose-800",
              "border-emerald-300 bg-emerald-50/95 hover:border-emerald-700 hover:bg-emerald-200 focus-visible:border-emerald-800 focus-visible:bg-emerald-200 active:border-2 active:border-emerald-900 active:bg-emerald-300 dark:border-emerald-700/80 dark:bg-emerald-950/90 dark:hover:border-emerald-400 dark:hover:bg-emerald-900 dark:active:border-2 dark:active:border-emerald-300 dark:active:bg-emerald-800",
            ];
            const rowTheme = rowThemes[Math.floor(idx / 3) % rowThemes.length];

            return (
              <Link
                key={sec.slug}
                href={href}
                className={`group flex flex-col items-center justify-between rounded-2xl border px-2 py-2.5 text-center text-slate-900 shadow-sm backdrop-blur-[2px] transition duration-150 active:scale-[0.97] dark:text-slate-100 ${rowTheme}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex h-10 min-w-10 max-w-full flex-nowrap items-center justify-center gap-0.5 whitespace-nowrap rounded-xl bg-gradient-to-br ${sec.gradient} px-2 text-lg leading-none text-slate-900 shadow-sm`}
                >
                  {sec.emoji}
                </span>
                <div className="mt-1.5 min-w-0 w-full">
                  <span className="block break-words text-xs font-extrabold leading-tight text-slate-900 group-active:font-black dark:text-white">
                    {["school","schools"].includes(sec.slug) ? "വിദ്യാഭ്യാസം" : sec.shortMl}
                  </span>
                  <span className="block break-words text-[10px] font-semibold leading-tight text-slate-700 group-active:text-slate-950 dark:text-slate-300 dark:group-active:text-white">
                    {sec.shortTitle}
                  </span>
                </div>
                <span className="mt-1 rounded-full bg-white/85 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 group-hover:bg-slate-900 group-hover:text-white group-active:bg-slate-950 group-active:text-white dark:bg-slate-800/90 dark:text-slate-200 dark:group-hover:bg-white dark:group-hover:text-slate-950">
                  {total}
                </span>
              </Link>
            );
          })}
        </div>
                    {sec.shortTitle}
                  </span>
                </div>
                <span className="mt-1 rounded-full bg-white/85 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 group-hover:bg-slate-900 group-hover:text-white group-active:bg-slate-950 group-active:text-white">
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


