import { notFound } from "next/navigation";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";


import { DriverDirectoryList } from "@/components/DriverDirectoryList";
import { TownBar } from "@/components/TownSelector";
import { AppShell, EmptyState } from "@/components/ui";
import { db } from "@/db";
import { directoryListings, drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getCategory } from "@/lib/categories";
import type { DriverContact } from "@/lib/types";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();

  await ensureSeeded().catch(() => undefined);
  await db
    .execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS service_type text`)
    .catch(() => null);

  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;
  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  let fromListings: DriverContact[] = [];
  try {
    const listingConditions = [
      eq(directoryListings.isActive, true),
      or(
        eq(directoryListings.category, category.slug),
        eq(directoryListings.serviceType, category.slug),
      ),
    ];
    if (selectedTown) {
      listingConditions.push(
        or(
          eq(directoryListings.townId, selectedTown.id),
          isNull(directoryListings.townId),
        )!,
      );
    }

    const listingRows = await db
      .select({
        listing: directoryListings,
        town: {
          name: towns.name,
          nameMl: towns.nameMl,
        },
      })
      .from(directoryListings)
      .leftJoin(towns, eq(directoryListings.townId, towns.id))
      .where(and(...listingConditions))
      .orderBy(desc(directoryListings.id));

    fromListings = listingRows.map(({ listing, town }) => ({
      id: listing.id,
      name: listing.name,
      mobile: listing.phone,
      vehicleNumber: listing.address || category.name,
      vehicleNotes: listing.notes ?? null,
      vehicleCategory: category.slug,
      townId: listing.townId ?? null,
      townName: town?.name ?? null,
      townNameMl: town?.nameMl ?? null,
    }));
  } catch {
    fromListings = [];
  }

  let fromDrivers: DriverContact[] = [];
  try {
    const driverConditions = [
      eq(drivers.vehicleCategory, category.slug),
      eq(drivers.isActive, true),
    ];
    if (selectedTown) {
      driverConditions.push(eq(drivers.townId, selectedTown.id));
    }

    const driverRows = await db
      .select({
        driver: {
          id: drivers.id,
          name: drivers.name,
          mobile: drivers.mobile,
          vehicleNumber: drivers.vehicleNumber,
          vehicleNotes: drivers.vehicleNotes,
          vehicleCategory: drivers.vehicleCategory,
          townId: drivers.townId,
        },
        town: {
          name: towns.name,
          nameMl: towns.nameMl,
        },
      })
      .from(drivers)
      .leftJoin(towns, eq(drivers.townId, towns.id))
      .where(and(...driverConditions))
      .orderBy(desc(drivers.id));

    fromDrivers = driverRows.map(({ driver, town }) => ({
      id: driver.id + 100000,
      name: driver.name,
      mobile: driver.mobile,
      vehicleNumber: driver.vehicleNumber,
      vehicleNotes: driver.vehicleNotes ?? null,
      vehicleCategory: driver.vehicleCategory,
      townId: driver.townId ?? null,
      townName: town?.name ?? null,
      townNameMl: town?.nameMl ?? null,
    }));
  } catch {
    fromDrivers = [];
  }

  const seenPhones = new Set<string>();
  const list: DriverContact[] = [...fromListings, ...fromDrivers].filter((entry) => {
    const key = String(entry.mobile || "").replace(/\D+/g, "");
    if (!key) return true;
    if (seenPhones.has(key)) return false;
    seenPhones.add(key);
    return true;
  });

  const townQuery = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  const addParams = new URLSearchParams();
  addParams.set("type", "vehicle");
  addParams.set("category", category.slug);
  if (selectedTown) addParams.set("town", selectedTown.slug);
  const addHref = `/add-number?${addParams.toString()}`;

  return (
    <AppShell
      title={category.name}
      subtitle={
        selectedTown
          ? `${category.subtitle} · ${selectedTown.name}`
          : category.subtitle
      }
      back={`/nattu-vandi${townQuery}`}
    >
      <div className="mb-4">
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      <div
        className={`mb-4 flex items-center gap-4 rounded-2xl bg-gradient-to-r ${category.gradient} p-4 text-white shadow-md`}
      >
        <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 text-4xl shadow-sm">
          <span aria-hidden="true">{category.emoji}</span>
        </div>
        <div>
          <p className="text-xl font-extrabold">{category.name}</p>
          <p className="text-xs text-white/90">{category.subtitle}</p>
          <p className="text-xs text-white/80">{category.malayalam}</p>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
        <span className="text-xs font-bold text-emerald-950">
          Add new vehicle / number?
        </span>
        <a
          href={addHref}
          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
        >
          + Add
        </a>
      </div>

      {list.length === 0 ? (
        <EmptyState
          emoji={category.emoji}
          title={
            selectedTown
              ? `No ${category.name.toLowerCase()} listed in ${selectedTown.name}`
              : `No ${category.name.toLowerCase()} listed yet`
          }
          text="Use the button above to add a number to this category."
        />
      ) : (
        <DriverDirectoryList category={category} initialDrivers={list} />
      )}
    </AppShell>
  );
}
