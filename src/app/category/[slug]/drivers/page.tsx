import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";

import { DriverDirectoryList } from "@/components/DriverDirectoryList";
import { TownBar } from "@/components/TownSelector";
import { AppShell, EmptyState, buttonClass } from "@/components/ui";
import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getCategory } from "@/lib/categories";
import { toDriverContact } from "@/lib/dto";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

/**
 * Driver Information (Directory) – lists ACTIVE drivers in the category
 * filtered by the selected town/village (or all towns if "all" is selected).
 */
export default async function DriverDirectoryPage({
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
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;
  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const conditions = [
    eq(drivers.vehicleCategory, category.slug),
    eq(drivers.isActive, true),
  ];
  if (selectedTown) {
    conditions.push(eq(drivers.townId, selectedTown.id));
  }

  const rows = await db
    .select({
      driver: {
        id: drivers.id,
        name: drivers.name,
        mobile: drivers.mobile,
        vehicleNumber: drivers.vehicleNumber,
        vehicleNotes: drivers.vehicleNotes,
        vehicleCategory: drivers.vehicleCategory,
        townId: drivers.townId,
        averageRating: drivers.averageRating,
        reviewCount: drivers.reviewCount,
      },
      town: {
        name: towns.name,
        nameMl: towns.nameMl,
      },
    })
    .from(drivers)
    .leftJoin(towns, eq(drivers.townId, towns.id))
    .where(and(...conditions))
    .orderBy(asc(drivers.name));

  const list = rows.map((r) => toDriverContact(r.driver, r.town));
  const townQuery = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  return (
    <AppShell
      title={`${category.name} Drivers`}
      subtitle={`${list.length} active driver${list.length === 1 ? "" : "s"}${
        selectedTown ? ` in ${selectedTown.name}` : ""
      } · tap Call or ★ Rate`}
      back={`/category/${category.slug}${townQuery}`}
    >
      <div className="mb-4">
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      {list.length === 0 ? (
        <EmptyState
          emoji={category.emoji}
          title={
            selectedTown
              ? `No ${category.name.toLowerCase()} drivers listed in ${selectedTown.name}`
              : `No ${category.name.toLowerCase()} drivers listed yet`
          }
          text={
            selectedTown
              ? "Switch to All Towns above to see nearby drivers, or send a booking request."
              : "You can still send a booking request – drivers will be notified when they join."
          }
          action={
            <div className="flex flex-col gap-2">
              <Link
                href={`/category/${category.slug}/book${townQuery}`}
                className={buttonClass("primary")}
              >
                Book a {category.name}
              </Link>
              {selectedTown ? (
                <Link
                  href={`/category/${category.slug}/drivers?town=all`}
                  className={buttonClass("outline", "sm")}
                >
                  Show drivers in all towns
                </Link>
              ) : null}
            </div>
          }
        />
      ) : (
        <DriverDirectoryList category={category} initialDrivers={list} />
      )}

      <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-center ring-1 ring-slate-200">
        <p className="text-sm text-slate-600">
          Prefer to let any available driver accept?
        </p>
        <Link
          href={`/category/${category.slug}/book${townQuery}`}
          className={buttonClass("primary", "md", "mt-2")}
        >
          Book a {category.name} instead
        </Link>
      </div>
    </AppShell>
  );
}
