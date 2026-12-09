import type { Metadata } from "next";

import { DirectoryList } from "@/components/DirectoryList";
import { TownBar } from "@/components/TownSelector";
import { Alert, AppShell } from "@/components/ui";
import { ensureSeeded } from "@/db/seed";
import { resolveServerTown } from "@/lib/towns";
import type { DirectoryListingDTO } from "@/lib/types";
import { getUnifiedCmsData } from "@/lib/unified-cms";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  const cms = await getUnifiedCmsData(section, null);
  return {
    title: `${cms.mainSection.title} · ${cms.mainSection.titleMl}`,
  };
}

export default async function DirectorySectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded().catch(() => undefined);
  const { section: sectionSlug } = await params;
  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;

  const { towns: townList, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const cms = await getUnifiedCmsData(
    sectionSlug,
    selectedTown?.id ?? null,
  );

  const mappedListings: DirectoryListingDTO[] = cms.cards.map((c) => ({
    id: c.id,
    townId: c.townId,
    townName: c.townName,
    townNameMl: c.townNameMl,
    townSlug: c.townSlug,
    isGlobal: c.isGlobal,
    category: c.category,
    subCategory: c.subCategory,
    serviceType: c.serviceType,
    name: c.name,
    address: c.address,
    phone: c.phone,
    notes: c.notes,
    isActive: true,
    sortOrder: c.sortOrder,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));

  const mappedSubs = cms.subSections.map((s) => ({
    slug: s.slug,
    parentCategory: s.parentSlug,
    name: s.title,
    malayalam: s.titleMl,
    emoji: s.emoji,
    badgeClass: s.badgeClass,
  }));

  return (
    <AppShell
      title={`${cms.mainSection.title} · ${cms.mainSection.titleMl}`}
      subtitle={`${cms.mainSection.emoji} ${cms.mainSection.subtitle}`}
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
          {cms.mainSection.isTownSpecific ? (
            <>
              📍{" "}
              <strong>
                {selectedTown
                  ? `${selectedTown.name} (${selectedTown.nameMl})`
                  : "All Towns"}
                :
              </strong>{" "}
              Showing listings for this section.
            </>
          ) : (
            <>
              🌐 <strong>Common across all towns:</strong> Showing{" "}
              {cms.mainSection.title} across Nammude Nadu.
            </>
          )}
        </Alert>
      </div>

      <DirectoryList
        section={{
          slug: cms.mainSection.slug,
          href: cms.mainSection.href,
          title: cms.mainSection.title,
          shortTitle: cms.mainSection.shortTitle,
          malayalam: cms.mainSection.titleMl,
          shortMl: cms.mainSection.shortMl,
          subtitle: cms.mainSection.subtitle,
          emoji: cms.mainSection.emoji,
          gradient: cms.mainSection.gradient,
          scope: cms.mainSection.isTownSpecific ? "town" : "global",
          categories: [cms.mainSection.slug],
        }}
        listings={mappedListings}
        subCategories={mappedSubs}
        selectedTownName={selectedTown?.name ?? null}
      />
    </AppShell>
  );
}