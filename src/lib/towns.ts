import "server-only";

import { asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";

import { db } from "@/db";
import { towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { toTownDTO } from "@/lib/dto";
import type { TownDTO } from "@/lib/types";

export const TOWN_COOKIE = "nn_town_slug";

const globalForSeed = globalThis as typeof globalThis & {
  __nnSeededPromise?: Promise<void>;
};

async function runSeedOnce(): Promise<void> {
  if (!globalForSeed.__nnSeededPromise) {
    globalForSeed.__nnSeededPromise = ensureSeeded()
      .then(() => undefined)
      .catch(() => undefined);
  }
  await globalForSeed.__nnSeededPromise;
}

const getCachedActiveTowns = unstable_cache(
  async (): Promise<TownDTO[]> => {
    await runSeedOnce();
    const rows = await db
      .select()
      .from(towns)
      .where(eq(towns.isActive, true))
      .orderBy(asc(towns.name));
    return rows.map(toTownDTO);
  },
  ["active-towns"],
  { revalidate: 60 },
);

export async function getActiveTowns(): Promise<TownDTO[]> {
  return getCachedActiveTowns();
}

/**
 * Resolve the currently selected town for Server Components:
 *  - `?town=all` -> null ("All Towns")
 *  - `?town=<slug>` -> matching active town (or null)
 *  - fallback to cookie `nn_town_slug` (`"all"` -> null, `<slug>` -> matching town)
 *  - returns `{ towns, selectedTown, hasExplicitSelection }`
 */
export async function resolveServerTown(queryTown?: string | null): Promise<{
  towns: TownDTO[];
  selectedTown: TownDTO | null;
  hasExplicitSelection: boolean;
}> {
  const list = await getActiveTowns();
  const store = await cookies();
  const cookieSlug = store.get(TOWN_COOKIE)?.value ?? null;
  const raw = queryTown !== undefined && queryTown !== null ? queryTown : cookieSlug;

  if (!raw) {
    return { towns: list, selectedTown: null, hasExplicitSelection: false };
  }
  if (raw === "all") {
    return { towns: list, selectedTown: null, hasExplicitSelection: true };
  }
  const match = list.find((t) => t.slug === raw) ?? null;
  return {
    towns: list,
    selectedTown: match,
    hasExplicitSelection: match !== null,
  };
}
