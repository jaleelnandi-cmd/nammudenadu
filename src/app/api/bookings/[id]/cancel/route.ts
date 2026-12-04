import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/schema";
import { fail, handleApiError, ok } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/bookings/:id/cancel  (public)
 * A customer may cancel only while the request is still 'open'.
 * The WHERE clause makes this atomic against a concurrent driver lock.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!UUID_RE.test(id)) return fail("Invalid booking id", 400);

    const [updated] = await db
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(bookings.id, id), eq(bookings.status, "open")))
      .returning();

    if (!updated) {
      return fail(
        "This booking can no longer be cancelled (a driver may have already accepted it).",
        409,
      );
    }

    return ok({
      booking: serializeBooking(updated, null, {
        includeCustomer: true,
        includeDriver: true,
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
