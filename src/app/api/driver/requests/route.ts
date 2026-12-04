import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { bookings, driverReviews, drivers, towns } from "@/db/schema";
import { handleApiError, ok } from "@/lib/api";
import { serializeBooking, toDriverContact } from "@/lib/dto";
import { requireDriver } from "@/lib/guards";
import type { DriverRequestsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/driver/requests
 * Returns, for the logged-in driver:
 *   open    – 'open' requests filtered STRICTLY by the driver's vehicle category
 *             (and matching townId or townless requests if the driver is assigned a town)
 *   active  – trips this driver has locked and not yet completed
 *   recent  – this driver's last few completed trips
 */
export async function GET() {
  try {
    const driver = await requireDriver();

    let driverTown: { name: string; nameMl: string } | null = null;
    if (driver.townId) {
      const [found] = await db
        .select({ name: towns.name, nameMl: towns.nameMl })
        .from(towns)
        .where(eq(towns.id, driver.townId))
        .limit(1);
      if (found) driverTown = found;
    }

    const openConditions = [
      eq(bookings.category, driver.vehicleCategory),
      eq(bookings.status, "open"),
    ];
    if (driver.townId) {
      openConditions.push(
        or(eq(bookings.townId, driver.townId), isNull(bookings.townId))!,
      );
    }

    const [openRows, activeRows, recentRows] = await Promise.all([
      db
        .select({ booking: bookings, town: towns })
        .from(bookings)
        .leftJoin(towns, eq(bookings.townId, towns.id))
        .where(and(...openConditions))
        .orderBy(asc(bookings.createdAt))
        .limit(100),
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
        .where(
          and(eq(bookings.driverId, driver.id), eq(bookings.status, "locked")),
        )
        .orderBy(desc(bookings.lockedAt)),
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
        .where(
          and(
            eq(bookings.driverId, driver.id),
            inArray(bookings.status, ["completed"]),
          ),
        )
        .orderBy(desc(bookings.completedAt))
        .limit(10),
    ]);

    const payload: DriverRequestsResponse = {
      driver: {
        ...toDriverContact(driver, driverTown),
        isActive: driver.isActive,
      },
      open: openRows.map((r) =>
        serializeBooking(
          r.booking,
          null,
          { includeCustomer: false, includeDriver: false },
          null,
          r.town,
        ),
      ),
      active: activeRows.map((r) =>
        serializeBooking(
          r.booking,
          r.driver,
          {
            includeCustomer: true,
            includeDriver: true,
          },
          r.review,
          r.town,
          driverTown,
        ),
      ),
      recent: recentRows.map((r) =>
        serializeBooking(
          r.booking,
          r.driver,
          {
            includeCustomer: true,
            includeDriver: true,
          },
          r.review,
          r.town,
          driverTown,
        ),
      ),
      serverTime: new Date().toISOString(),
    };

    return ok(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
