import Link from "next/link";
import { asc, eq } from "drizzle-orm";

import { TownBar } from "@/components/TownSelector";
import { Alert, AppShell, CallButton, EmptyState } from "@/components/ui";
import { db } from "@/db";
import { directoryListings, directorySections, towns } from "@/db/schema";
import { resolveServerTown } from "@/lib/towns";
import { displayPhone } from "@/lib/utils";

export const dynamic = "force-dynamic";

type SubSectionItem = {
  id: string | number;
  slug: string;
  title: string;
  titleMl?: string | null;
  emoji?: string | null;
};

const VEHICLE_FALLBACK_SUBSECTIONS: SubSectionItem[] = [
  { id: "sub-auto", slug: "auto", title: "Auto", titleMl: "ഓട്ടോ", emoji: "🛺" },
  { id: "sub-car", slug: "car", title: "Car", titleMl: "കാർ", emoji: "🚗" },
  {
    id: "sub-goods",
    slug: "goods",
    title: "Goods Vehicle",
    titleMl: "ഗുഡ്സ് വെഹിക്കിൾ",
    emoji: "🚚",
  },
  {
    id: "sub-traveller",
    slug: "traveller",
    title: "Traveller",
    titleMl: "ട്രാവലർ",
    emoji: "🚐",
  },
  { id: "sub-bus", slug: "bus", title: "Bus", titleMl: "ബസ്", emoji: "🚌" },
];

export default async function DirectorySectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section: sectionSlug } = await params;
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;
  const selectedSub = typeof query.sub === "string" ? query.sub : "all";
  const searchText = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const allSections = await db
    .select()
    .from(directorySections)
    .where(eq(directorySections.isActive, true))
    .orderBy(asc(directorySections.sortOrder), asc(directorySections.id))
    .catch(() => []);

  const isVehicleSection = ["vehicles", "vehicle", "nattu-vandi", "nattu_vandi"].includes(
    sectionSlug.toLowerCase(),
  );
  const isShopSection = ["shop", "shops"].includes(sectionSlug.toLowerCase());

  const mainSection =
    allSections.find(
      (s) =>
        !s.parentSlug &&
        (s.slug === sectionSlug ||
          (isVehicleSection &&
            ["vehicles", "vehicle", "nattu-vandi", "nattu_vandi"].includes(s.slug)) ||
          (isShopSection && ["shop", "shops"].includes(s.slug))),
    ) ?? null;

  const isTownSpecific =
    mainSection !== null
      ? Boolean(mainSection.isTownSpecific)
      : isVehicleSection || isShopSection;

  const slugVariants = isVehicleSection
    ? ["vehicles", "vehicle", "nattu-vandi", "nattu_vandi"]
    : isShopSection
      ? ["shop", "shops"]
      : [sectionSlug];

  const parentSet = new Set([sectionSlug.toLowerCase(), ...slugVariants.map((s) => s.toLowerCase())]);
  const dbSubSections: SubSectionItem[] = allSections.filter(
    (s) => s.parentSlug && parentSet.has(s.parentSlug.trim().toLowerCase()),
  );

  const subSections: SubSectionItem[] = (() => {
    if (!isVehicleSection) return dbSubSections;
    const map = new Map<string, SubSectionItem>();
    const hasDbGoodsSub = dbSubSections.some((x) => /goods/i.test(String(x.slug || "")));
    for (const item of VEHICLE_FALLBACK_SUBSECTIONS) {
      if (item.slug === "goods" && hasDbGoodsSub) continue;
      map.set(item.slug.toLowerCase(), item);
    }
    for (const item of dbSubSections) {
      map.set(item.slug.toLowerCase(), item);
    }
    return Array.from(map.values());
  })();

  const allActive = await db
    .select()
    .from(directoryListings)
    .where(eq(directoryListings.isActive, true))
    .orderBy(asc(directoryListings.sortOrder), asc(directoryListings.id))
    .catch(() => []);

  const catSet = new Set(slugVariants.map((s) => s.toLowerCase()));
  const byCategory = allActive.filter((r) =>
    catSet.has((r.category || "").trim().toLowerCase()),
  );

  const rawListings = selectedTown
    ? byCategory.filter((r) => r.townId === selectedTown.id || Boolean(r.isGlobal))
    : byCategory;

  const townMap = new Map(townList.map((t) => [t.id, t]));

  const filteredListings = rawListings.filter((item) => {
    if (selectedSub !== "all") {
      const subTarget = selectedSub.trim().toLowerCase();
      const noteMatch = (item.notes || "").match(/\[SUB:([^\]]+)\]/i);
      const noteSub = noteMatch ? noteMatch[1].trim().toLowerCase() : "";
      const candidates = [
        (item.subCategory || "").trim().toLowerCase(),
        (item.serviceType || "").trim().toLowerCase(),
        noteSub,
      ].filter(Boolean);
      const matchesSub = candidates.some(
        (val) =>
          val === subTarget ||
          val.includes(subTarget) ||
          subTarget.includes(val) ||
          val.slice(0, 4) === subTarget.slice(0, 4),
      );
      if (!matchesSub) return false;
    }
    if (searchText) {
      const hay = [item.name, item.phone, item.address, item.notes]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(searchText)) return false;
    }
    return true;
  });

  const fallbackTitleMl = isVehicleSection
    ? "വാഹനങ്ങൾ"
    : isShopSection
      ? "കടകൾ"
      : sectionSlug;
  const fallbackTitleEn = isVehicleSection ? "Vehicles" : isShopSection ? "Shops" : sectionSlug;

  const activeSubSection =
    selectedSub !== "all"
      ? subSections.find((s) => s.slug.toLowerCase() === selectedSub.toLowerCase()) ?? null
      : null;
  const titleMl = mainSection?.titleMl || fallbackTitleMl;
  const titleEn = mainSection?.title || fallbackTitleEn;
  const emoji = mainSection?.emoji || "📞";

  const townQueryPart = selectedTown
    ? `&town=${encodeURIComponent(selectedTown.slug)}`
    : "";
  const baseHref = `/directory/${encodeURIComponent(sectionSlug)}${
    selectedTown ? `?town=${encodeURIComponent(selectedTown.slug)}` : ""
  }`;

  return (
    <AppShell
      title={titleMl && titleEn && titleMl.trim().toLowerCase() !== titleEn.trim().toLowerCase() ? `${titleMl} · ${titleEn}` : (titleMl || titleEn)}
      subtitle={`${emoji} Telephone Directory`}
      back={selectedTown ? `/?town=${encodeURIComponent(selectedTown.slug)}` : "/"}
    >
      {isTownSpecific ? (
        <div className="mb-3">
          <TownBar
            towns={townList}
            selectedTown={selectedTown}
            hasExplicitSelection={hasExplicitSelection}
            compact
          />
        </div>
      ) : (
        <div className="mb-3">
          <Alert kind="info">
            <strong>Common across all towns:</strong> Showing {titleMl} numbers.
          </Alert>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2">
        <span className="text-xs font-bold text-slate-700">പുതിയ നമ്പർ ചേർക്കണോ?</span>
        <Link
          href={`/add-number?section=${encodeURIComponent(sectionSlug)}${
            selectedSub !== "all" ? `&sub=${encodeURIComponent(selectedSub)}` : ""
          }${townQueryPart}`}
          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
        >
          + Add Number
        </Link>
      </div>

      <form method="GET" className="mb-4 flex gap-2">
        {selectedTown ? (
          <input type="hidden" name="town" value={selectedTown.slug} />
        ) : null}
        {selectedSub !== "all" ? (
          <input type="hidden" name="sub" value={selectedSub} />
        ) : null}
        <input
          type="search"
          name="q"
          defaultValue={searchText}
          placeholder="പേര്, നമ്പർ, സ്ഥലം അല്ലെങ്കിൽ കുറിപ്പ് തിരയുക..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-700"
        >
          Search
        </button>
      </form>

      {selectedSub !== "all" ? (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="mx-auto flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl sm:my-4 sm:h-[calc(100vh-2rem)] sm:rounded-3xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:rounded-t-3xl">
              <div className="min-w-0">
                <div className="truncate text-base font-extrabold text-slate-900">
                  {activeSubSection?.emoji ? `${activeSubSection.emoji} ` : ""}
                  {activeSubSection?.titleMl || activeSubSection?.title || selectedSub}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {filteredListings.length} numbers
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={selectedTown ? `/?town=${encodeURIComponent(selectedTown.slug)}` : "/"}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                >
                  Home
                </Link>
                <Link
                  href={baseHref}
                  aria-label="Close"
                  className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700"
                >
                  Close ✕
                </Link>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {filteredListings.length === 0 ? (
                <EmptyState
                  emoji="📞"
                  title="നമ്പറുകൾ ഒന്നും കണ്ടെത്തിയില്ല"
                  text="ഈ വിഭാഗത്തിൽ നിലവിൽ നമ്പറുകൾ ചേർത്തിട്ടില്ല."
                />
              ) : (
                filteredListings.map((item) => {
                  const townName = item.townId ? townMap.get(item.townId)?.name : "Common";
                  const cleanNotes = (item.notes || "")
                    .replace(/\[SUB:[^\]]*\]/gi, "")
                    .replace(/\[PHOTO:[^\]]*\]/gi, "")
                    .replace(/\[MAP:[^\]]*\]/gi, "")
                    .replace(/\[POPUP:[\s\S]*?\]/gi, "")
                    .trim();
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                    >
                      <div className="min-w-0">
                        <div className="mb-1 flex flex-wrap gap-1.5">
                          {townName ? (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                              {townName}
                            </span>
                          ) : null}
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            {activeSubSection?.title || selectedSub}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">{item.name}</div>
                        {item.address ? (
                          <div className="text-xs text-slate-600">{item.address}</div>
                        ) : null}
                        {cleanNotes ? (
                          <div className="mt-0.5 text-xs text-sky-700">{cleanNotes}</div>
                        ) : null}
                        <div className="mt-1 text-sm font-extrabold text-slate-900">
                          {displayPhone(item.phone)}
                        </div>
                      </div>
                      {item.phone ? <CallButton mobile={item.phone} /> : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
      {subSections.length > 0 ? (
        <div className="mb-4">
          <p className="mb-2 text-xs font-extrabold text-slate-700">
            സബ്-സെക്ഷനുകൾ (Sub-Sections)
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Link
              href={baseHref}
              className={`rounded-xl border px-2.5 py-2 text-center text-xs font-extrabold ${
                selectedSub === "all"
                  ? "border-sky-600 bg-sky-100 text-sky-950"
                  : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              എല്ലാം (All)
            </Link>
            {subSections.map((sub, idx) => {
              const active = selectedSub.toLowerCase() === sub.slug.toLowerCase();
              const subHref = `/directory/${encodeURIComponent(
                sectionSlug,
              )}?sub=${encodeURIComponent(sub.slug)}${townQueryPart}`;
              const rowThemes = [
                "border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100",
                "border-rose-300 bg-rose-50 text-rose-950 hover:bg-rose-100",
                "border-sky-300 bg-sky-50 text-sky-950 hover:bg-sky-100",
                "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100",
                "border-violet-300 bg-violet-50 text-violet-950 hover:bg-violet-100",
              ];
              const rowClass = rowThemes[Math.floor((idx + 1) / 3) % rowThemes.length];
              return (
                <Link
                  key={sub.id}
                  href={subHref}
                  className={`rounded-xl border px-2.5 py-2 text-center ${
                    active
                      ? "border-emerald-700 bg-emerald-200 text-emerald-950 ring-2 ring-emerald-500/40"
                      : rowClass
                  }`}
                >
                  <div className="truncate text-xs font-extrabold">
                    {sub.emoji ? `${sub.emoji} ` : ""}
                    {sub.titleMl || sub.title}
                  </div>
                  <div className="truncate text-[10px] font-semibold text-slate-600">
                    {sub.title}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {filteredListings.length === 0 ? (
        <EmptyState
          emoji={emoji}
          title="നമ്പറുകൾ ഒന്നും കണ്ടെത്താനായില്ല"
          text="മറ്റൊരു സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുകയോ തിരച്ചിൽ മാറ്റി ശ്രമിക്കുകയോ ചെയ്യുക."
        />
      ) : (
        <ul className="space-y-2.5">
          {filteredListings.map((item, idx) => {
            const townObj = item.townId ? townMap.get(item.townId) : null;
            const rowBg =
              idx % 2 === 0
                ? "border-slate-200 bg-white"
                : "border-sky-100 bg-sky-50/50";
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-3.5 shadow-2xs ${rowBg}`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {item.isGlobal
                          ? "Common"
                          : townObj
                            ? `${townObj.nameMl || townObj.name}`
                            : "Town"}
                      </span>
                      {item.subCategory || item.serviceType ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-amber-200">
                          {item.subCategory || item.serviceType}
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-1 text-sm font-extrabold text-slate-900">
                      {item.name}
                    </h3>
                    {item.address ? (
                      <p className="text-xs text-slate-600">{item.address}</p>
                    ) : null}
                    {item.notes ? (
                      <p className="mt-0.5 text-xs text-blue-800">{item.notes}</p>
                    ) : null}
                    <p className="mt-1 text-sm font-black tabular-nums text-slate-950">
                      {displayPhone(item.phone)}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <CallButton mobile={item.phone} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}