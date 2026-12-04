import { desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { bookings, driverReviews, drivers, towns } from "@/db/schema";
import { fail, handleApiError, ok } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/bookings/track?ids=<uuid>,<uuid>  (public)
 * Customers track the bookings saved on their device.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const ids = (searchParams.get("ids") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => UUID_RE.test(s))
      .slice(0, 30);

    if (ids.length === 0) {
      return ok({ bookings: [], serverTime: new Date().toISOString() });
    }

    const rows = await db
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
      .where(inArray(bookings.id, ids))
      .orderBy(desc(bookings.createdAt));

    return ok({
      bookings: rows.map((r) =>
        serializeBooking(
          r.booking,
          r.driver,
          {
            includeCustomer: true,
            includeDriver: true,
          },
          r.review,
          r.town,
          r.town,
        ),
      ),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("invalid input syntax")) {
      return fail("Invalid booking id", 400);
    }
    return handleApiError(err);
  }
}
