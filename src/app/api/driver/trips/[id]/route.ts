import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { bookings } from "@/db/schema";
import { fail, handleApiError, ok, parseJson } from "@/lib/api";
import { serializeBooking } from "@/lib/dto";
import { requireDriver } from "@/lib/guards";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const actionSchema = z.object({
  action: z.enum(["complete", "release"]),
});

/**
 * POST /api/driver/trips/:id   Body: { action: "complete" | "release" }
 *  - complete: mark the driver's own locked trip as completed
 *  - release : put the trip back to 'open' so another driver can take it
 *              (used when the driver cannot make it after all)
 * Both are guarded by driver_id = me AND status = 'locked'.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const driver = await requireDriver();
    const { id } = await params;
    if (!UUID_RE.test(id)) return fail("Invalid booking id", 400);
    const { action } = await parseJson(req, actionSchema);

    const now = new Date();
    const patch =
      action === "complete"
        ? { status: "completed" as const, completedAt: now, updatedAt: now }
        : {
            status: "open" as const,
            driverId: null,
            lockedAt: null,
            updatedAt: now,
          };

    const [updated] = await db
      .update(bookings)
      .set(patch)
      .where(
        and(
          eq(bookings.id, id),
          eq(bookings.driverId, driver.id),
          eq(bookings.status, "locked"),
        ),
      )
      .returning();

    if (!updated) {
      return fail("This trip is not in your active list anymore.", 409);
    }

    return ok({
      booking: serializeBooking(updated, action === "complete" ? driver : null, {
        includeCustomer: action === "complete",
        includeDriver: true,
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
