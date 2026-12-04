import { and, count, desc, eq, gte } from "drizzle-orm";

import { db } from "@/db";
import {
  bookings,
  directoryListings,
  driverReviews,
  drivers,
  towns,
} from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import type { AdminOverviewResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET /api/admin/overview – stats, active trips and recent bookings. */
export async function GET() {
  try {
    await ensureSeeded();
    await requireAdmin();

    // "Today" in Indian Standard Time
    const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const startOfDayIst = new Date(
      Date.UTC(
        nowIst.getUTCFullYear(),
        nowIst.getUTCMonth(),
        nowIst.getUTCDate(),
      ) -
        5.5 * 60 * 60 * 1000,
    );

    const [
      [{ value: totalDrivers }],
      [{ value: activeDrivers }],
      [{ value: openBookings }],
      [{ value: activeTrips }],
      [{ value: completedToday }],
      [{ value: totalTowns }],
      [{ value: totalListings }],
      activeRows,
      recentRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(drivers),
      db.select({ value: count() }).from(drivers).where(eq(drivers.isActive, true)),
      db.select({ value: count() }).from(bookings).where(eq(bookings.status, "open")),
      db.select({ value: count() }).from(bookings).where(eq(bookings.status, "locked")),
      db
        .select({ value: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.status, "completed"),
            gte(bookings.completedAt, startOfDayIst),
          ),
        ),
      db.select({ value: count() }).from(towns),
      db.select({ value: count() }).from(directoryListings),
      db
        .select({
          booking: bookings,
          driver: drivers,
          review: driverReviews,
          town: towns,
        })
        .from(bookings)
        .leftJoin(drivers, eq(bookings.driverId, drivers.id))
        .leftJoin(driverReviews, eq(driverReviews.bookingId, bookings.id))
        .leftJoin(towns, eq(bookings.townId, towns.id))
        .where(eq(bookings.status, "locked"))
        .orderBy(desc(bookings.lockedAt))
        .limit(50),
      db
        .select({
          booking: bookings,
          driver: drivers,
          review: driverReviews,
          town: towns,
        })
        .from(bookings)
        .leftJoin(drivers, eq(bookings.driverId, drivers.id))
        .leftJoin(driverReviews, eq(driverReviews.bookingId, bookings.id))
        .leftJoin(towns, eq(bookings.townId, towns.id))
        .orderBy(desc(bookings.createdAt))
        .limit(40),
    ]);

    const full = { includeCustomer: true, includeDriver: true };
    const payload: AdminOverviewResponse = {
      stats: {
        totalDrivers,
        activeDrivers,
        openBookings,
        activeTrips,
        completedToday,
        totalTowns,
        totalListings,
      },
      activeTrips: activeRows.map((r) =>
        serializeBooking(r.booking, r.driver, full, r.review, r.town, r.town),
      ),
      recentBookings: recentRows.map((r) =>
        serializeBooking(r.booking, r.driver, full, r.review, r.town, r.town),
      ),
      serverTime: new Date().toISOString(),
    };
    return ok(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
