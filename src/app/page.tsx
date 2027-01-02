import Link from "next/link";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";

import { GlobalHomeSearch } from "@/components/GlobalHomeSearch";
import { HomeBulletinsBar } from "@/components/HomeBulletinsBar";
import { SiteFooter } from "@/components/SiteFooter";
import { TownBar } from "@/components/TownSelector";
import { db } from "@/db";
import { directoryListings, directorySections } from "@/db/schema";
import { APP_NAME, APP_NAME_EN, VEHICLE_HUB_NAME, VEHICLE_HUB_NAME_EN } from "@/lib/config";
import { resolveServerTown } from "@/lib/towns";

export const revalidate = 60;

const DEFAULT_COMMON_SECTIONS = [
  { slug: "government", title: "Government Offices", titleMl: "സർക്കാർ ഓഫീസ്", emoji: "🏛️", sortOrder: 1 },
  { slug: "school", title: "Education", titleMl: "സ്കൂൾ / വിദ്യാഭ്യാസം", emoji: "🎓", sortOrder: 2 },
  { slug: "emergency", title: "Emergency Numbers", titleMl: "അത്യാഹിത നമ്പർ", emoji: "🚨", sortOrder: 3 },
  { slug: "hospital", title: "Hospitals", titleMl: "ആശുപത്രി", emoji: "🏥", sortOrder: 4 },
  { slug: "hotel", title: "Hotels", titleMl: "ഹോട്ടൽ", emoji: "🍽️", sortOrder: 5 },
  { slug: "service", title: "Services", titleMl: "സർവീസുകൾ", emoji: "🛠️", sortOrder: 6 },
  { slug: "representatives", title: "Public Representatives", titleMl: "ജനപ്രതിനിധികൾ", emoji: "👔", sortOrder: 7 },
  { slug: "home_products", title: "Home Products", titleMl: "വീട്ടിലെ ഉൽപ്പന്നം", emoji: "🏠", sortOrder: 8 },
  { slug: "institutions_finance", title: "Banks & Institutions", titleMl: "ബാങ്ക് & പൊതുസ്ഥാപനങ്ങൾ", emoji: "🏦", sortOrder: 9 },
  { slug: "places_of_worship", title: "Places of Worship", titleMl: "ആരാധനാലയങ്ങൾ", emoji: "🕌", sortOrder: 10 },
  { slug: "entertainment", title: "Entertainment", titleMl: "വിനോദ കേന്ദ്രങ്ങൾ", emoji: "🎭", sortOrder: 11 },
  { slug: "palliative_care", title: "Palliative Care", titleMl: "പാലിയേറ്റീവ് കെയർ", emoji: "💚", sortOrder: 12 },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const [dbSections, countRows] = await Promise.all([
    db
      .select()
      .from(directorySections)
      .where(and(eq(directorySections.isActive, true), isNull(directorySections.parentSlug)))
      .orderBy(asc(directorySections.sortOrder), asc(directorySections.id))
      .catch(() => []),
    db
      .select({
        category: directoryListings.category,
        cnt: sql<number>`count(*)::int`,
      })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.isActive, true),
          selectedTown
            ? or(eq(directoryListings.townId, selectedTown.id), eq(directoryListings.isGlobal, true))
            : eq(directoryListings.isActive, true),
        ),
      )
      .groupBy(directoryListings.category)
      .catch(() => []),
  ]);

  const countByCategory = new Map<string, number>();
  for (const row of countRows) {
    countByCategory.set(row.category, row.cnt);
  }

  const usedSlugs = new Set<string>();
  const townSpecificSections = dbSections.filter((s) => s.isTownSpecific);
  const hasVehiclesTownSec = townSpecificSections.some((s) =>
    ["vehicles", "vehicle", "nattu-vandi", "nattu_vandi"].includes(s.slug),
  );
  const hasShopTownSec = townSpecificSections.some((s) => s.slug === "shop");

  const topTownCards = [
    ...(!hasVehiclesTownSec
      ? [
          {
            slug: "vehicles",
            title: VEHICLE_HUB_NAME_EN,
            titleMl: VEHICLE_HUB_NAME,
            emoji: "🚗",
          },
        ]
      : []),
    ...(!hasShopTownSec
      ? [
          {
            slug: "shop",
            title: "Shops",
            titleMl: "കടകൾ",
            emoji: "🛍️",
          },
        ]
      : []),
    ...townSpecificSections.map((s) => ({
      slug: s.slug,
      title: s.title,
      titleMl: s.titleMl || s.title,
      emoji: s.emoji || "📍",
    })),
  ]
    .filter((card) => {
      if (usedSlugs.has(card.slug)) return false;
      usedSlugs.add(card.slug);
      return true;
    })
    .slice(0, 2);

  const dbCommonSections = dbSections
    .filter((s) => !s.isTownSpecific && !usedSlugs.has(s.slug))
    .map((s) => {
      usedSlugs.add(s.slug);
      return {
        slug: s.slug,
        title: s.title,
        titleMl: s.titleMl || s.title,
        emoji: s.emoji || "📞",
      };
    });

  const fallbackCommonSections = DEFAULT_COMMON_SECTIONS
    .filter((s) => !usedSlugs.has(s.slug))
    .map((s) => {
      usedSlugs.add(s.slug);
      return {
        slug: s.slug,
        title: s.title,
        titleMl: s.titleMl,
        emoji: s.emoji,
      };
    });

  const commonCards = [...dbCommonSections, ...fallbackCommonSections].slice(0, 12);

  const townParam = selectedTown ? `?town=${encodeURIComponent(selectedTown.slug)}` : "";

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-white sm:my-4 sm:min-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:shadow-lg sm:ring-1 sm:ring-slate-200">
      {/* Uniform Header: Centered Bold Rounded Malayalam Title + Thick Green Directory | Right Logo */}
      <header className="relative z-10 overflow-hidden border-b border-sky-200/90 bg-[#d8eeff] sm:rounded-t-2xl">
        {/* Layer 1: Full-bleed flag wave stretching edge to edge */}
        <div className="relative flex h-[118px] w-full flex-col items-center justify-between overflow-hidden px-2 pt-1 pb-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/header-flag.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Layer 2: Central circular emblem raised slightly & gap-filled */}
          <div className="relative z-10 -mt-0.5 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#dff2ff]/90 p-0.5 shadow-[0_4px_10px_rgba(15,76,156,0.24)] ring-1 ring-white/80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/header-emblem.png"
              alt={APP_NAME}
              className="h-full w-full object-contain"
            />
          </div>

          {/* Layer 3: Wordmark shifted down clear of the green wave */}
          <div className="relative z-10 mt-2 flex h-[28px] max-w-[162px] items-center justify-center rounded-full bg-white/75 px-2.5 py-0.5 backdrop-blur-[1px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/header-wordmark.png"
              alt={`${APP_NAME} · ${APP_NAME_EN}`}
              className="h-full w-auto object-contain drop-shadow-[0_1px_1.5px_rgba(255,255,255,0.95)]"
            />
          </div>
        </div>

        {/* Separator & Thick Rounded Bold Title */}
        <div className="border-t border-sky-200/80 bg-gradient-to-b from-[#e6f4ff] to-[#f4faff] px-2 py-1.5 text-center shadow-inner">
          <h1
            style={{
              fontFamily: "var(--font-baloo-chettan), 'Noto Sans Malayalam', sans-serif",
              WebkitTextStroke: "0.5px #0b3b7d",
              paintOrder: "stroke fill",
              color: "#0f4c9c",
              textShadow: "0 1px 0 rgba(255,255,255,0.95), 0 2px 4px rgba(15,76,156,0.25)",
            }}
            className="text-[16.5px] font-extrabold leading-tight tracking-tight"
          >
            അത്യാവശ്യ ഫോൺ നമ്പറുകൾ
          </h1>
        </div>

        <div className="flex items-center justify-center gap-1 bg-slate-950 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-200">
          <span className="uppercase text-amber-300">Designed by</span>
          <span className="min-w-[48px]"></span>
        </div>
      </header>

      <main className="relative z-10 flex-1 px-2.5 pb-3 pt-2">

        {/* Compact Search */}
        <div className="mb-2">
          <GlobalHomeSearch />
        </div>

        {/* Town Selector */}
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
          promptOnFirstVisit
          compact
        />

        {/* Top 2 Cards: Light Green */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {topTownCards.map((sec) => {
            const total = countByCategory.get(sec.slug) ?? 0;
            return (
              <Link
                key={sec.slug}
                href={`/directory/${sec.slug}${townParam}`}
                className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-slate-900 transition hover:border-emerald-500 hover:bg-emerald-100"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-base ring-1 ring-emerald-200">
                  {sec.emoji}
                </span>
                <div className="min-w-0 leading-tight">
                  <span className="block truncate text-[12.5px] font-extrabold text-slate-900">
                    {sec.titleMl}
                  </span>
                  <span className="block truncate text-[9.5px] font-semibold text-emerald-900/80">
                    {sec.title} · {total}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* 12 Cards Grid: Light Blue with subtle background telephone watermark */}
        <div className="mt-2.5 rounded-2xl border border-sky-200 bg-sky-50/80 p-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {commonCards.map((sec) => {
              const total = countByCategory.get(sec.slug) ?? 0;
              return (
                <Link
                  key={sec.slug}
                  href={`/directory/${sec.slug}${townParam}`}
                  className="relative flex min-h-[72px] flex-col items-center justify-center overflow-hidden rounded-xl border border-sky-200/90 bg-white/85 px-1.5 py-1.5 text-center text-slate-900 transition hover:border-sky-400 hover:bg-sky-100/80"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-1 right-1 text-[28px] opacity-10 select-none"
                  >
                    📞
                  </span>
                  <span className="relative z-10 text-[13px] leading-none">{sec.emoji}</span>
                  <span className="relative z-10 mt-1 line-clamp-2 text-[10px] font-extrabold leading-[1.12] text-slate-900">
                    {sec.titleMl}
                  </span>
                  {total > 0 ? (
                    <span className="relative z-10 mt-0.5 text-[8.5px] font-semibold text-sky-900/75">
                      {total}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Single-row Add & Quick Links */}
        <div className="mt-2.5 flex items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-bold">
          <Link
            href={`/add-number${townParam}`}
            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-700"
          >
            + Add Number
          </Link>
          <div className="flex items-center gap-2 text-slate-700">
            <Link href="/bulletins" className="hover:text-slate-950">
              Bulletins
            </Link>
            <Link href="/download" className="hover:text-slate-950">
              App
            </Link>
            <Link href="/contact" className="hover:text-slate-950">
              Contact
            </Link>
          </div>
        </div>
      </main>

      <div className="relative z-10 border-t border-slate-100">
        <HomeBulletinsBar />
        <SiteFooter showAdmin />
      </div>
    </div>
  );
}











