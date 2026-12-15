import Link from "next/link";
import { and, eq, or, sql } from "drizzle-orm";

import { CardLaunchLink, CardTransitionHost } from "@/components/CardTransition";
import { GlobalHomeSearch } from "@/components/GlobalHomeSearch";
import { ScrollingNoticeBanner } from "@/components/ScrollingNoticeBanner";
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
    .filter((s) => {
      const nSlug = normSlug(s.slug);
      const isDuplicateVehicle = ["vehicle", "vehicles", "naattuvandi", "nattu_vandi", "vahan"].includes(nSlug);
      return !s.parentSlug && !BUILTIN_SLUGS.has(nSlug) && !isDuplicateVehicle;
    })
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

  return (
    <>
      <CardTransitionHost />
      <div
        className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-2xl sm:ring-1 sm:ring-white/20"
        style={{
          background:
            "radial-gradient(ellipse 68% 45% at 50% 38%, rgba(254, 243, 199, 0.72) 0%, rgba(209, 250, 229, 0.32) 45%, rgba(6, 59, 45, 0) 78%), linear-gradient(90deg, #042f24 0%, #0b5342 22%, #65997d 42%, #e6cfb3 50%, #c97343 58%, #8c310e 78%, #5c1d06 100%)",
        }}
      >
        {/* Subtle vertical repeating glow overlay for continuous depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 240px, rgba(255,255,255,0.65), transparent 65%)",
            backgroundSize: "100% 520px",
            backgroundRepeat: "repeat-y",
          }}
        />

        {/* Top Hero Banner with hero-bg.png and overlay text */}
        <header className="relative z-10 min-h-[168px] w-full overflow-hidden border-b border-white/20 sm:rounded-t-3xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-bg.png"
            alt={`${APP_NAME} · ${APP_NAME_EN}`}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          {/* Subtle readability vignette + bottom blend into page gradient */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-[#083b2e]/75"
          />

          <div className="relative z-10 flex min-h-[168px] flex-col justify-between p-3">
            {/* Top badges */}
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg border border-white/30 bg-black/45 px-2.5 py-1 text-[11px] font-extrabold tracking-tight text-white shadow-md backdrop-blur-md">
                നാട്ടിലെ നമ്പർ
              </span>
              <span className="rounded-lg border border-white/30 bg-black/45 px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-amber-200 shadow-md backdrop-blur-md">
                LOCAL DIRECTORY
              </span>
            </div>

            {/* Center Glass Title Card ("നമ്മുടെ നാട്" & details) */}
            <div className="mx-auto my-1.5 w-full max-w-[92%] rounded-2xl border border-white/30 bg-black/35 px-3.5 py-2.5 text-center shadow-lg backdrop-blur-md">
              <h1
                className="text-[22px] sm:text-[25px] font-black leading-tight tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
              >
                {APP_NAME || "നമ്മുടെ നാട്"}
              </h1>
              <p className="mt-0.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                {APP_NAME_EN || "NAMMUDE NAADU"}
              </p>
              <p className="mt-1 text-[10.5px] font-semibold text-emerald-100/95">
                നാട്ടിലെ മുഴുവൻ സേവനങ്ങളും ഫോൺ നമ്പറുകളും ഒറ്റ വിരൽത്തുമ്പിൽ
              </p>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 px-3.5 pb-6 pt-3">
          <div className="mb-2.5 rounded-2xl border-2 border-amber-400/90 bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-400 px-2.5 py-2 text-center shadow-[0_6px_0_#92400e,0_12px_18px_rgba(0,0,0,0.3)]">
            <p
              className="whitespace-nowrap text-[16px] sm:text-[18px] font-black text-red-950 leading-tight tracking-normal drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]"
              style={{ WebkitTextStroke: "0.55px #450a0a" }}
            >
              അത്യാവശ്യ ഫോൺ നമ്പറുകൾ
            </p>
          </div>

          <ScrollingNoticeBanner page="main" />
          <div className="mt-1.5 scale-[0.96] origin-top">
            <GlobalHomeSearch />
          </div>
          <div className="space-y-2">
            <TownBar
              towns={townList}
              selectedTown={selectedTown}
              hasExplicitSelection={hasExplicitSelection}
              promptOnFirstVisit
              compact
            />
          </div>

          <div className="mb-2 mt-4 flex items-center justify-between rounded-xl border border-white/20 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-white drop-shadow-xs">
              📍 {selectedTown ? `${selectedTown.name} Services` : "Town Services"}
            </h2>
            <span className="rounded-full border border-emerald-300/40 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-bold text-emerald-200 shadow-2xs">
              Town-specific
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CardLaunchLink
              href={`/nattu-vandi${townParam}`}
              title="നാട്ടുവണ്ടി"
              tone="blue"
              className="group flex h-full flex-col justify-center rounded-2xl border border-white/45 bg-white/80 px-3 py-2.5 text-slate-900 shadow-md backdrop-blur-md transition hover:border-emerald-400 hover:bg-white/95 focus-visible:border-emerald-500 active:scale-[0.99]"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-xs ring-1 ring-emerald-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/auto.png"
                    alt=""
                    className="max-h-full max-w-full object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-sm font-extrabold leading-tight text-slate-950">
                    {VEHICLE_HUB_NAME}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] font-semibold leading-tight text-slate-800">
                    {VEHICLE_HUB_NAME_EN} · Vehicles
                  </span>
                </div>
              </div>
            </CardLaunchLink>

            {resolvedShopSec ? (
              <Link
                href={`${resolvedShopSec.href}${townParam}`}
                className="group flex h-full flex-col justify-center rounded-2xl border border-white/45 bg-white/80 px-3 py-2.5 text-slate-900 shadow-md backdrop-blur-md transition hover:border-orange-400 hover:bg-white/95 focus-visible:border-orange-500 active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${resolvedShopSec.gradient} text-lg text-white shadow-sm`}
                  >
                    {resolvedShopSec.emoji}
                  </span>
                  <div className="min-w-0">
                    <span className="block break-words text-[13px] font-extrabold leading-snug text-slate-950">
                      {resolvedShopSec.malayalam}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] font-semibold leading-tight text-slate-800">
                      {resolvedShopSec.title}
                    </span>
                  </div>
                </div>
              </Link>
            ) : null}
          </div>

          <div className="mb-1.5 mt-3.5 flex items-center justify-between rounded-xl border border-white/20 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-white drop-shadow-xs">
              🌐 Common Across All Towns
            </h2>
            <span className="rounded-full border border-orange-300/40 bg-orange-950/75 px-2 py-0.5 text-[10px] font-bold text-orange-200 shadow-2xs">
              All towns
            </span>
          </div>

          <div className="grid auto-rows-fr grid-cols-3 gap-1.5">
            {resolvedGlobalSections.map((sec, idx) => {
              const href = selectedTown ? `${sec.href}${townParam}` : sec.href;

              const rowThemes = [
                "border-emerald-200/60 bg-white/78 hover:border-emerald-400 hover:bg-white/95",
                "border-amber-200/60 bg-white/82 hover:border-amber-400 hover:bg-white/95",
                "border-orange-200/60 bg-white/78 hover:border-orange-400 hover:bg-white/95",
                "border-teal-200/60 bg-white/82 hover:border-teal-400 hover:bg-white/95",
                "border-yellow-200/60 bg-white/78 hover:border-yellow-400 hover:bg-white/95",
              ];
              const rowTheme = rowThemes[Math.floor(idx / 3) % rowThemes.length];

              return (
                <Link
                  key={sec.slug}
                  href={href}
                  className={`group flex h-full min-h-[96px] flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center text-slate-900 shadow-md backdrop-blur-md transition active:scale-[0.98] ${rowTheme}`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-8 min-w-8 max-w-full flex-nowrap items-center justify-center gap-0.5 whitespace-nowrap rounded-lg bg-gradient-to-br ${sec.gradient} px-1.5 text-sm leading-none text-white shadow-sm`}
                  >
                    {sec.emoji}
                  </span>
                  <div className="mt-1.5 min-w-0 w-full">
                    <span className="block break-words text-[10.5px] font-extrabold leading-[1.15] text-slate-950 group-active:font-black">
                      {["school", "schools"].includes(sec.slug)
                        ? "വിദ്യാഭ്യാസം"
                        : sec.shortMl}
                    </span>
                    <span className="mt-0.5 block break-words text-[8.5px] font-semibold leading-[1.1] text-slate-800 group-active:text-slate-950">
                      {sec.shortTitle}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </main>

        <div className="relative z-10 rounded-t-2xl border-t border-white/20 bg-black/35 backdrop-blur-md">
          <SiteFooter showAdmin />
        </div>
      </div>
    </>
  );
}
