import { count, eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

/** GET /api/admin/overview – directory & driver stats overview. */
export async function GET() {
  try {
    await ensureSeeded();
    await requireAdmin();

    const [
      [{ value: totalDrivers }],
      [{ value: activeDrivers }],
      [{ value: totalTowns }],
      [{ value: totalListings }],
      [{ value: activeListings }],
    ] = await Promise.all([
      db.select({ value: count() }).from(drivers),
      db.select({ value: count() }).from(drivers).where(eq(drivers.isActive, true)),
      db.select({ value: count() }).from(towns),
      db.select({ value: count() }).from(directoryListings),
      db.select({ value: count() }).from(directoryListings).where(eq(directoryListings.isActive, true)),
    ]);

    return ok({
      stats: {
        totalDrivers,
        activeDrivers,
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
