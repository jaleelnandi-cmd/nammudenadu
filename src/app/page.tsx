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
  { slug: "government", title: "Government Offices", titleMl: "à´¸àµ¼à´•àµà´•à´¾àµ¼ à´“à´«àµ€à´¸àµ", emoji: "ðŸ›ï¸", sortOrder: 1 },
  { slug: "school", title: "Education", titleMl: "à´¸àµà´•àµ‚àµ¾ / à´µà´¿à´¦àµà´¯à´¾à´­àµà´¯à´¾à´¸à´‚", emoji: "ðŸ«", sortOrder: 2 },
  { slug: "emergency", title: "Emergency Numbers", titleMl: "à´…à´¤àµà´¯à´¾à´¹à´¿à´¤ à´¨à´®àµà´ªàµ¼", emoji: "ðŸš¨", sortOrder: 3 },
  { slug: "hospital", title: "Hospitals", titleMl: "à´†à´¶àµà´ªà´¤àµà´°à´¿", emoji: "ðŸ¥", sortOrder: 4 },
  { slug: "hotel", title: "Hotels", titleMl: "à´¹àµ‹à´Ÿàµà´Ÿàµ½", emoji: "ðŸ½ï¸", sortOrder: 5 },
  { slug: "service", title: "Services", titleMl: "à´¸àµ¼à´µàµ€à´¸àµà´•àµ¾", emoji: "ðŸ› ï¸", sortOrder: 6 },
  { slug: "representatives", title: "Public Representatives", titleMl: "à´œà´¨à´ªàµà´°à´¤à´¿à´¨à´¿à´§à´¿à´•àµ¾", emoji: "ðŸ§‘â€ðŸ’¼", sortOrder: 7 },
  { slug: "home_products", title: "Home Products", titleMl: "à´µàµ€à´Ÿàµà´Ÿà´¿à´²àµ† à´‰àµ½à´ªàµà´ªà´¨àµà´¨à´‚", emoji: "ðŸ¡", sortOrder: 8 },
  { slug: "institutions_finance", title: "Banks & Institutions", titleMl: "à´¬à´¾à´™àµà´•àµ & à´ªàµŠà´¤àµà´¸àµà´¥à´¾à´ªà´¨à´™àµà´™àµ¾", emoji: "ðŸ¦", sortOrder: 9 },
  { slug: "places_of_worship", title: "Places of Worship", titleMl: "à´†à´°à´¾à´§à´¨à´¾à´²à´¯à´™àµà´™àµ¾", emoji: "ðŸ•Œ", sortOrder: 10 },
  { slug: "entertainment", title: "Entertainment", titleMl: "à´µà´¿à´¨àµ‹à´¦ à´•àµ‡à´¨àµà´¦àµà´°à´™àµà´™àµ¾", emoji: "ðŸŽ­", sortOrder: 11 },
  { slug: "palliative_care", title: "Palliative Care", titleMl: "à´ªà´¾à´²à´¿à´¯àµ‡à´±àµà´±àµ€à´µàµ à´•àµ†à´¯àµ¼", emoji: "ðŸ’š", sortOrder: 12 },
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
            emoji: "ðŸš—",
          },
        ]
      : []),
    ...(!hasShopTownSec
      ? [
          {
            slug: "shop",
            title: "Shops",
            titleMl: "à´•à´Ÿà´•àµ¾",
            emoji: "ðŸ›ï¸",
          },
        ]
      : []),
    ...townSpecificSections.map((s) => ({
      slug: s.slug,
      title: s.title,
      titleMl: s.titleMl || s.title,
      emoji: s.emoji || "ðŸ“",
    })),
  ].filter((card) => {
    if (usedSlugs.has(card.slug)) return false;
    usedSlugs.add(card.slug);
    return true;
  });

  const dbCommonSections = dbSections
    .filter((s) => !s.isTownSpecific && !usedSlugs.has(s.slug))
    .map((s) => {
      usedSlugs.add(s.slug);
      return {
        slug: s.slug,
        title: s.title,
        titleMl: s.titleMl || s.title,
        emoji: s.emoji || "ðŸ“ž",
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

  const commonCards = [...dbCommonSections, ...fallbackCommonSections];

  const townParam = selectedTown ? `?town=${encodeURIComponent(selectedTown.slug)}` : "";

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-white sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-200">
      <header className="relative z-10 w-full overflow-hidden border-b border-sky-200/80 bg-[#d8eeff] sm:rounded-t-3xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/publiclogo-banner.png.png"
          alt={`${APP_NAME} Â· ${APP_NAME_EN}`}
          className="block h-auto w-full object-cover"
        />
        <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-extrabold tracking-tight text-blue-900 shadow-xs ring-1 ring-blue-200">
          à´¨à´¾à´Ÿàµà´Ÿà´¿à´²àµ† à´¨à´®àµà´ªàµ¼
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-indigo-900 shadow-xs ring-1 ring-indigo-200">
          LOCAL DIRECTORY
        </span>
      </header>

      <main className="relative z-10 flex-1 px-3.5 pb-6 pt-3">
        <div className="mb-2.5 rounded-2xl border-2 border-amber-500 bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-400 px-2.5 py-1.5 text-center shadow-sm">
          <p className="whitespace-nowrap text-[16px] font-black leading-none text-red-950 sm:text-[18px]">
            à´…à´¤àµà´¯à´¾à´µà´¶àµà´¯ à´«àµ‹àµº à´¨à´®àµà´ªà´±àµà´•àµ¾
          </p>
          <p className="mt-1 inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-lg bg-slate-950 px-2.5 py-0.5 text-[10px] font-black leading-tight tracking-tight text-amber-200 shadow-xs sm:text-[11px]">
            <span className="rounded bg-amber-400/20 px-1.5 py-0.2 text-[9px] uppercase tracking-wider text-amber-300">
              Designed by
            </span>
            <span></span>
          </p>
        </div>
        <div className="mb-3">
          <GlobalHomeSearch />
        </div>

        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
          promptOnFirstVisit
          compact
        />

        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            {selectedTown ? `${selectedTown.name} Sections` : "Town Sections"}
          </h2>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            Town-specific
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {topTownCards.map((sec) => {
            const total = countByCategory.get(sec.slug) ?? 0;
            return (
              <Link
                key={sec.slug}
                href={`/directory/${sec.slug}${townParam}`}
                className="flex h-full flex-col justify-between rounded-2xl border border-emerald-300 bg-emerald-50/90 px-3 py-2.5 text-slate-900 shadow-xs transition hover:border-emerald-600 hover:bg-emerald-100"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-xs">
                    {sec.emoji}
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-extrabold leading-tight text-slate-900">
                      {sec.titleMl}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] font-semibold leading-tight text-slate-700">
                      {sec.title} Â· {total}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mb-2 mt-4 flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            Common Across All Towns
          </h2>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 ring-1 ring-sky-200">
            All towns
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {commonCards.map((sec) => {
            const total = countByCategory.get(sec.slug) ?? 0;
            return (
              <Link
                key={sec.slug}
                href={`/directory/${sec.slug}${townParam}`}
                className="flex min-h-[96px] flex-col items-center justify-center rounded-2xl border border-sky-200 bg-sky-50/70 px-2 py-2.5 text-center text-slate-900 shadow-xs transition hover:border-sky-500 hover:bg-sky-100"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-base shadow-xs">
                  {sec.emoji}
                </span>
                <div className="mt-1.5 w-full min-w-0">
                  <span className="block break-words text-[10.5px] font-extrabold leading-[1.15] text-slate-900">
                    {sec.titleMl}
                  </span>
                  <span className="mt-0.5 block truncate text-[8.5px] font-semibold leading-[1.1] text-slate-600">
                    {sec.title} ({total})
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <div className="relative z-10">
        <HomeBulletinsBar />
      <SiteFooter showAdmin />
      </div>
    </div>
  );
}

