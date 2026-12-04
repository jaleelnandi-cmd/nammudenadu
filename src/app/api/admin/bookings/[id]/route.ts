import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { bookings } from "@/db/schema";
import { fail, handleApiError, ok, parseJson } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({ action: z.enum(["cancel", "complete"]) });

/**
 * POST /api/admin/bookings/:id  Body: { action: "cancel" | "complete" }
 * Lets the admin clean up stale requests / close trips drivers forgot to end.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!UUID_RE.test(id)) return fail("Invalid booking id", 400);
    const { action } = await parseJson(req, schema);
    const now = new Date();

    const [updated] =
      action === "cancel"
        ? await db
            .update(bookings)
            .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
            .where(and(eq(bookings.id, id), inArray(bookings.status, ["open", "locked"])))
            .returning()
        : await db
            .update(bookings)
            .set({ status: "completed", completedAt: now, updatedAt: now })
            .where(and(eq(bookings.id, id), eq(bookings.status, "locked")))
            .returning();

    if (!updated) return fail("Booking is not in a state that allows this action.", 409);
    return ok({
      booking: serializeBooking(updated, null, { includeCustomer: true, includeDriver: false }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
