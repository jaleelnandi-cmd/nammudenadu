import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/schema";
import { ApiError, fail, handleApiError, ok } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";
import { requireDriver } from "@/lib/guards";
import { bookingRef } from "@/lib/utils";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/driver/requests/:id/accept  – "Accept & Lock Order"
 *
 * Enforces TWO atomic rules inside a per-driver serialized transaction:
 *  1. Sequential Trip Lock: a driver CANNOT accept/lock a second trip while
 *     they already have an active ('locked') trip not yet marked 'Completed'.
 *  2. Race-Safe Booking Lock: a single UPDATE guarded by `status = 'open'`
 *     (and the driver's category) guarantees only ONE driver can lock an order.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const driver = await requireDriver();
    const { id } = await params;
    if (!UUID_RE.test(id)) return fail("Invalid booking id", 400);

    const locked = await db.transaction(async (tx) => {
      // Serialize concurrent lock attempts by the same driver
      await tx.execute(sql`select pg_advisory_xact_lock(${driver.id})`);

      const [activeTrip] = await tx
        .select({
          id: bookings.id,
          pickupLocation: bookings.pickupLocation,
          dropLocation: bookings.dropLocation,
        })
        .from(bookings)
        .where(
          and(eq(bookings.driverId, driver.id), eq(bookings.status, "locked")),
        )
        .limit(1);

      if (activeTrip) {
        const ref = bookingRef(activeTrip.id);
        throw new ApiError(
          409,
          `You already have an active locked trip (#${ref}). Please mark your current trip as Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി) first before accepting another trip.`,
          "DRIVER_HAS_ACTIVE_TRIP",
        );
      }

      const now = new Date();
      const [updated] = await tx
        .update(bookings)
        .set({
          status: "locked",
          driverId: driver.id,
          lockedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(bookings.id, id),
            eq(bookings.status, "open"),
            eq(bookings.category, driver.vehicleCategory),
          ),
        )
        .returning();

      if (!updated) {
        throw new ApiError(
          409,
          "Sorry, this request was just accepted by another driver or cancelled.",
          "BOOKING_UNAVAILABLE",
        );
      }

      return updated;
    });

    // The accepting driver immediately gets the customer's contact details.
    return ok({
      booking: serializeBooking(locked, driver, {
        includeCustomer: true,
        includeDriver: true,
      }),
    });
  } catch (err) {
    // Belt-and-suspenders catch for partial unique index `bookings_one_active_per_driver_idx`
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "23505"
    ) {
      return fail(
        "You already have an active locked trip. Please mark your current trip as Completed (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി) first.",
        409,
        "DRIVER_HAS_ACTIVE_TRIP",
      );
    }
    return handleApiError(err);
  }
}
