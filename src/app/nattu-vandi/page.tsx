import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";

import { MyBookingsLink } from "@/components/MyBookingsLink";
import { TownBar } from "@/components/TownSelector";
import { AppShell } from "@/components/ui";
import { db } from "@/db";
import { drivers } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { CATEGORIES } from "@/lib/categories";
import { VEHICLE_HUB_NAME, VEHICLE_HUB_NAME_EN, VEHICLE_HUB_TAGLINE } from "@/lib/config";
import { resolveServerTown } from "@/lib/towns";

export const metadata: Metadata = {
  title: `${VEHICLE_HUB_NAME} · ${VEHICLE_HUB_NAME_EN}`,
};
export const dynamic = "force-dynamic";

const VEHICLE_IMAGES: Record<string, string> = {
  auto: "/auto.png",
  car: "/car.png",
  goods: "/goods vehicle.png",
  "goods-vehicle": "/goods vehicle.png",
  traveller: "/traveller.png",
  bus: "/bus.png",
};

/**
 * Dedicated Vehicle Booking Sub-Hub ("നാട്ടുവണ്ടി" / Nattu Vandi)
 * Filtered by the currently selected town/village, with links to My Bookings,
 * the 5 vehicle types, and Driver Portal.
 */
export default async function NattuVandiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded().catch(() => undefined);
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const driverConditions = [eq(drivers.isActive, true)];
  if (selectedTown) {
    driverConditions.push(eq(drivers.townId, selectedTown.id));
  }

  const driverCounts = await db
    .select({
      category: drivers.vehicleCategory,
      cnt: sql<number>`count(*)::int`,
    })
    .from(drivers)
    .where(and(...driverConditions))
    .groupBy(drivers.vehicleCategory);

  const countMap = new Map(driverCounts.map((r) => [r.category, r.cnt]));
  const townQuery = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  return (
    <AppShell
      title={`${VEHICLE_HUB_NAME} · ${VEHICLE_HUB_NAME_EN}`}
      subtitle={
        selectedTown
          ? `Local vehicles in ${selectedTown.name}`
          : "All local vehicles & drivers"
      }
      back="/"
      right={
        <Link
          href="/driver"
          className="rounded-full bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
        >
          Driver
        </Link>
      }
    >
      <div className="mb-4 rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 p-4 text-white shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
          {VEHICLE_HUB_NAME_EN}
        </p>
        <h2 className="mt-0.5 text-2xl font-extrabold">{VEHICLE_HUB_NAME}</h2>
        <p className="mt-1 text-xs text-emerald-50">{VEHICLE_HUB_TAGLINE}</p>
      </div>

      <div className="mb-3">
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      <MyBookingsLink />

      <h2 className="mb-3 mt-6 text-sm font-bold uppercase tracking-wide text-slate-500">
        Choose a vehicle type
      </h2>

      <div className="grid grid-cols-2 gap-3.5">
        {CATEGORIES.map((cat) => {
          const isFullWidth = cat.slug === "bus";
          const driverCount = countMap.get(cat.slug) ?? 0;
          const imageSrc = VEHICLE_IMAGES[cat.slug] ?? cat.image ?? "/car.png";

          return (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}${townQuery}`}
              className={`group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.14)] transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg active:scale-[0.98] ${
                isFullWidth
                  ? "col-span-2 flex items-center justify-center gap-5 px-6 py-4"
                  : "flex flex-col items-center text-center"
              }`}
            >
              <div
                className={`flex items-center justify-center ${
                  isFullWidth ? "h-24 w-36 shrink-0" : "h-24 w-full"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageSrc}
                  alt={cat.name}
                  className="max-h-full max-w-full object-contain transition duration-200 group-hover:scale-105"
                />
              </div>
              <div className={isFullWidth ? "text-left" : "mt-2"}>
                <span className="block text-lg font-extrabold leading-snug text-slate-900">
                  {cat.name}
                </span>
                <span className="block text-xs font-medium text-slate-500">
                  {cat.malayalam}
                </span>
                <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {driverCount} driver{driverCount === 1 ? "" : "s"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}