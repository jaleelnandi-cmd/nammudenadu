import { count, eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

/** GET /api/admin/overview – directory stats overview. */
export async function GET() {
  try {
    await ensureSeeded();
    await requireAdmin();

    const [[{ value: totalTowns }], [{ value: totalListings }], [{ value: activeListings }]] =
      await Promise.all([
        db.select({ value: count() }).from(towns),
        db.select({ value: count() }).from(directoryListings),
        db.select({ value: count() }).from(directoryListings).where(eq(directoryListings.isActive, true)),
      ]);

    return ok({
      stats: {
        totalTowns,
        totalListings,
        activeListings,
      },
      activeTrips: [],
      recentBookings: [],
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}