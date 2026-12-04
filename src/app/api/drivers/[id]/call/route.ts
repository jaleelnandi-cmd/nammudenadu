import { and, desc, eq, gte, isNull } from "drizzle-orm";

import { db } from "@/db";
import { driverCalls, driverReviews, drivers } from "@/db/schema";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { logDriverCallSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/drivers/:id/call  (public)
 * Records a direct customer call to an active driver so a post-call rating can
 * be linked to this call record. Reuses an unreviewed call from the same device
 * within the last 10 minutes to prevent duplicate spam logs.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!checkRateLimit(`call:${clientKey(req)}`, 30, 10 * 60 * 1000)) {
      throw new ApiError(429, "Too many requests. Please try again shortly.");
    }

    const driverId = Number((await params).id);
    if (!Number.isInteger(driverId) || driverId <= 0) {
      return fail("Invalid driver id", 400);
    }

    const data = await parseJson(req, logDriverCallSchema);

    const [driver] = await db
      .select({ id: drivers.id, isActive: drivers.isActive })
      .from(drivers)
      .where(eq(drivers.id, driverId))
      .limit(1);

    if (!driver || !driver.isActive) {
      return fail("Driver not found or inactive", 404);
    }

    // Reuse a recent unreviewed call from the same device within 10 minutes
    if (data.deviceId) {
      const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
      const [recent] = await db
        .select({ callId: driverCalls.id })
        .from(driverCalls)
        .leftJoin(driverReviews, eq(driverReviews.callId, driverCalls.id))
        .where(
          and(
            eq(driverCalls.driverId, driverId),
            eq(driverCalls.deviceId, data.deviceId),
            gte(driverCalls.createdAt, tenMinsAgo),
            isNull(driverReviews.id),
          ),
        )
        .orderBy(desc(driverCalls.createdAt))
        .limit(1);

      if (recent) {
        return ok({ callId: recent.callId, driverId });
      }
    }

    const [created] = await db
      .insert(driverCalls)
      .values({
        driverId,
        deviceId: data.deviceId,
        customerMobile: data.customerMobile,
        customerName: data.customerName,
      })
      .returning({ id: driverCalls.id, createdAt: driverCalls.createdAt });

    return ok(
      {
        callId: created.id,
        driverId,
        createdAt: created.createdAt.toISOString(),
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
