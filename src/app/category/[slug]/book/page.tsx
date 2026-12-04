import { notFound } from "next/navigation";

import { BookingForm } from "@/components/BookingForm";
import { AppShell } from "@/components/ui";
import { getCategory } from "@/lib/categories";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();

  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;
  const { towns, selectedTown } = await resolveServerTown(queryTown);

  const townQuery = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

  return (
    <AppShell
      title={`Book a ${category.name}`}
      subtitle={
        selectedTown
          ? `${category.emoji} ${category.subtitle} · ${selectedTown.name}`
          : `${category.emoji} ${category.subtitle}`
      }
      back={`/category/${category.slug}${townQuery}`}
    >
      <BookingForm
        category={category}
        towns={towns}
        initialTownId={selectedTown?.id ?? null}
      />
    </AppShell>
  );
}
