import { eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings, towns } from "@/db/schema";
import { handleApiError, ok, parseJson } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";
import { createBookingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/bookings  (public – no login)
 * Creates a live trip request with status = 'open' (optionally tagged to a town).
 */
export async function POST(req: Request) {
  try {
    const data = await parseJson(req, createBookingSchema);

    let bookingTown: { id: number; name: string; nameMl: string } | null = null;
    if (data.townId) {
      const [found] = await db
        .select({ id: towns.id, name: towns.name, nameMl: towns.nameMl })
        .from(towns)
        .where(eq(towns.id, data.townId))
        .limit(1);
      if (found) bookingTown = found;
    }

    const [booking] = await db
      .insert(bookings)
      .values({
        category: data.category,
        townId: bookingTown?.id ?? null,
        pickupLocation: data.pickupLocation,
        dropLocation: data.dropLocation,
        isNow: data.isNow,
        scheduledAt:
          data.isNow || !data.scheduledAt ? null : new Date(data.scheduledAt),
        notes: data.notes,
        customerMobile: data.customerMobile,
        customerName: data.customerName,
        status: "open",
      })
      .returning();

    return ok(
      {
        booking: serializeBooking(
          booking,
          null,
          { includeCustomer: true, includeDriver: true },
          null,
          bookingTown,
        ),
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
