import { notFound, redirect } from "next/navigation";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";

import { DirectoryList } from "@/components/DirectoryList";
import { TownBar } from "@/components/TownSelector";
import { Alert, AppShell } from "@/components/ui";
import { db } from "@/db";
import { directoryListings, directorySections, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import {
  getDirectorySection,
  getSubCategoriesForCategory,
  mapCustomMainSections,
} from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

export default async function DirectorySectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section: sectionSlug } = await params;

  // Backward-compatible redirects
  if (sectionSlug === "shops-hotels") {
    redirect("/directory/shops");
  }
  if (sectionSlug === "services") {
    redirect("/services");
  }

  await ensureSeeded().catch(() => undefined);

  // Fetch custom sections & sub-sections created by Admin
  const allCustomSections = await db
    .select()
    .from(directorySections)
    .where(eq(directorySections.isActive, true))
    .orderBy(asc(directorySections.sortOrder), asc(directorySections.title));

  // Resolve either built-in section or custom admin-created main section
  let section = getDirectorySection(sectionSlug);
  if (!section) {
    const customMains = mapCustomMainSections(allCustomSections);
    section = customMains.find((s) => s.slug === sectionSlug);
  }
  if (!section) notFound();

  const primaryCategory = section.categories[0] ?? section.slug;
  const subCategories = getSubCategoriesForCategory(
    primaryCategory,
    allCustomSections,
  );

  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const conditions = [
    eq(directoryListings.isActive, true),
    inArray(directoryListings.category, section.categories.length > 0 ? section.categories : [section.slug]),
  ];

  if (section.scope === "town") {
    if (selectedTown) {
      conditions.push(eq(directoryListings.townId, selectedTown.id));
    } else {
      conditions.push(
        or(eq(towns.isActive, true), isNull(directoryListings.townId))!,
      );
    }
  } else {
    // Global/Common categories appear across ALL towns regardless of selected town
    conditions.push(
      or(
        eq(directoryListings.isGlobal, true),
        isNull(directoryListings.townId),
        eq(towns.isActive, true),
      )!,
    );
  }

  let rows: Array<{ listing: typeof directoryListings.$inferSelect; town: typeof towns.$inferSelect | null }> = [];
  try {
    rows = await db
    .select({ listing: directoryListings, town: towns })
    .from(directoryListings)
    .leftJoin(towns, eq(directoryListings.townId, towns.id))
    .where(and(...conditions))
    .orderBy(asc(directoryListings.name));

  } catch {
    rows = [];
  }

  const listings = rows.map((r) => toDirectoryListingDTO(r.listing, r.town));

  return (
    <AppShell
      title={section.title}
      subtitle={`${section.emoji} ${section.malayalam}`}
      back="/"
    >
      <div className="mb-4">
        <TownBar
          towns={townList}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      {section.scope === "global" ? (
        <div className="mb-4">
          <Alert kind="info">
            🌐 <strong>Common across all towns:</strong> All{" "}
            {section.title.toLowerCase()} are available for every town &amp;
            village in{" "}
            {selectedTown
              ? `${selectedTown.name} and surrounding areas`
              : "Nammude Nadu"}
            .
          </Alert>
        </div>
      ) : null}

      <DirectoryList
        section={section}
        listings={listings}
        subCategories={subCategories}
        selectedTownName={selectedTown?.name ?? null}
      />
    </AppShell>
  );
}