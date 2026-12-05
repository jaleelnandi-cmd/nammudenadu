import "server-only";

import type { db } from "@/db";

type DbOrTx = Pick<typeof db, "select" | "update">;

export async function recalculateDriverRating(
  _tx: DbOrTx,
  _driverId: number,
): Promise<{ averageRating: number; reviewCount: number }> {
  return { averageRating: 0, reviewCount: 0 };
}