import "server-only";

import { eq, sql } from "drizzle-orm";

import type { db } from "@/db";
import { driverReviews, drivers } from "@/db/schema";

type DbOrTx = Pick<typeof db, "select" | "update">;

/**
 * Recalculate and persist `average_rating` and `review_count` for a driver
 * directly from `driver_reviews`. Run inside the same transaction as any
 * review insert/update/delete so the cached totals never drift.
 */
export async function recalculateDriverRating(
  tx: DbOrTx,
  driverId: number,
): Promise<{ averageRating: number; reviewCount: number }> {
  const [agg] = await tx
    .select({
      avg: sql<number>`coalesce(round(avg(${driverReviews.rating})::numeric, 2)::float8, 0)`,
      cnt: sql<number>`count(*)::int`,
    })
    .from(driverReviews)
    .where(eq(driverReviews.driverId, driverId));

  const averageRating = Number(agg?.avg ?? 0);
  const reviewCount = Number(agg?.cnt ?? 0);

  await tx
    .update(drivers)
    .set({
      averageRating,
      reviewCount,
      updatedAt: new Date(),
    })
    .where(eq(drivers.id, driverId));

  return { averageRating, reviewCount };
}
