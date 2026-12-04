import type { Metadata } from "next";
import { and, asc, eq } from "drizzle-orm";

import { ServicesList } from "@/components/ServicesList";
import { TownBar } from "@/components/TownSelector";
import { Alert, AppShell } from "@/components/ui";
import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { toDirectoryListingDTO } from "@/lib/dto";
import { resolveServerTown } from "@/lib/towns";

export const metadata: Metadata = {
  title: "Services · സർവീസുകൾ",
};
export const dynamic = "force-dynamic";

/**
 * Dedicated Services Page (/services) – COMMON across ALL towns & villages.
 * Covers Workshop, AC service, Fridge & washing machine repair, Dish/DTH,
 * CCTV installation/service, and other local technical services.
 */
export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded().catch(() => undefined);
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const rows = await db
    .select({ listing: directoryListings, town: towns })
    .from(directoryListings)
    .leftJoin(towns, eq(directoryListings.townId, towns.id))
    .where(
      and(
        eq(directoryListings.isActive, true),
        eq(directoryListings.category, "service"),
      ),
    )
    .orderBy(asc(directoryListings.name));

  const listings = rows.map((r) => toDirectoryListingDTO(r.listing, r.town));

  return (
    <AppShell
      title="Services · സർവീസുകൾ"
      subtitle="🛠️ Workshop, AC, Fridge, Dish, CCTV & Home Repair"
      back="/"
    >
      <div className="mb-4">
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      <div className="mb-4">
        <Alert kind="info">
          🌐 <strong>Common across all towns:</strong> All service providers
          listed here serve{" "}
          {selectedTown
            ? `${selectedTown.name} and all nearby towns/villages`
            : "every town & village in Nammude Nadu"}
          .
        </Alert>
      </div>

      <ServicesList listings={listings} />
    </AppShell>
  );
}
