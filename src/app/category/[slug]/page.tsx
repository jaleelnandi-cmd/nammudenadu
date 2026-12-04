import Link from "next/link";
import { notFound } from "next/navigation";

import { TownBar } from "@/components/TownSelector";
import { AppShell } from "@/components/ui";
import { getCategory } from "@/lib/categories";
import { resolveServerTown } from "@/lib/towns";

export const dynamic = "force-dynamic";

/**
 * Category Action Screen – two clear options:
 *   1. Book a Vehicle (creates an open request for drivers in this category)
 *   2. Driver Information (directory with direct call buttons)
 */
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

  const query = await searchParams;
  const queryTown = typeof query.town === "string" ? query.town : undefined;
  const { towns, selectedTown, hasExplicitSelection } =
    await resolveServerTown(queryTown);

  const townQuery = selectedTown
    ? `?town=${encodeURIComponent(selectedTown.slug)}`
    : "";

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
          towns={towns}
          selectedTown={selectedTown}
          hasExplicitSelection={hasExplicitSelection}
        />
      </div>

      <div
        className={`flex items-center gap-4 rounded-2xl bg-gradient-to-r ${category.gradient} p-4 text-white shadow-md`}
      >
        <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={category.image}
            alt={category.name}
            className="max-h-full max-w-full object-contain"
          />
        </div>
        <div>
          <p className="text-2xl font-extrabold">{category.name}</p>
          <p className="text-sm text-white/90">{category.subtitle}</p>
          <p className="text-xs text-white/80">{category.malayalam}</p>
        </div>
      </div>

      <p className="mt-6 text-sm font-semibold text-slate-600">
        What would you like to do?
      </p>

      <div className="mt-3 grid gap-3">
        <Link
          href={`/category/${category.slug}/book${townQuery}`}
          className="flex items-center gap-4 rounded-2xl border-2 border-emerald-600 bg-emerald-600 p-5 text-white shadow-md transition active:scale-[0.99]"
        >
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-3xl"
            aria-hidden="true"
          >
            📋
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-extrabold">Book a Vehicle</span>
            <span className="block text-sm text-emerald-50">
              Send a request – the nearest available{" "}
              {category.name.toLowerCase()} driver will accept &amp; call you
            </span>
          </span>
          <span className="text-2xl" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          href={`/category/${category.slug}/drivers${townQuery}`}
          className="flex items-center gap-4 rounded-2xl border-2 border-slate-200 bg-white p-5 text-slate-900 shadow-sm transition hover:bg-slate-50 active:scale-[0.99]"
        >
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-3xl"
            aria-hidden="true"
          >
            📞
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-extrabold">
              Driver Information
            </span>
            <span className="block text-sm text-slate-500">
              See {selectedTown ? `${selectedTown.name} ` : "all "}
              {category.name.toLowerCase()} drivers, vehicle numbers &amp; call
              them directly
            </span>
          </span>
          <span className="text-2xl text-slate-400" aria-hidden="true">
            ›
          </span>
        </Link>
      </div>

      <div className="mt-6 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
        <strong>No account needed.</strong> Your booking reference is saved on
        this phone so you can track it under{" "}
        <Link href="/my-bookings" className="underline">
          My Bookings
        </Link>
        .
      </div>
    </AppShell>
  );
}
