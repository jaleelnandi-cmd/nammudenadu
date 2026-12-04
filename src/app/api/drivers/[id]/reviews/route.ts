import { and, desc, eq, gte } from "drizzle-orm";

import { db } from "@/db";
import { driverReviews, drivers } from "@/db/schema";
import { fail, handleApiError, ok } from "@/lib/api";
import { toBookingReviewDTO, toPublicReviewDTO } from "@/lib/dto";
import type { DriverReviewsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/drivers/:id/reviews?deviceId=...  (public)
 * Returns the driver's average rating, review count, latest customer reviews,
 * and (if `deviceId` is provided) the caller's recent call review within 24h
 * so the UI can offer seamless editing instead of duplicate submissions.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const driverId = Number((await params).id);
    if (!Number.isInteger(driverId) || driverId <= 0) {
      return fail("Invalid driver id", 400);
    }

    const { searchParams } = new URL(req.url);
    const deviceId = searchParams.get("deviceId")?.trim() || null;

    const [driver] = await db
      .select({
        id: drivers.id,
        averageRating: drivers.averageRating,
        reviewCount: drivers.reviewCount,
      })
      .from(drivers)
      .where(eq(drivers.id, driverId))
      .limit(1);

    if (!driver) return fail("Driver not found", 404);

    const recentRows = await db
      .select()
      .from(driverReviews)
      .where(eq(driverReviews.driverId, driverId))
      .orderBy(desc(driverReviews.updatedAt))
      .limit(25);

    let myRecentCallReview = null;
    if (deviceId && deviceId.length >= 6) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [mine] = await db
        .select()
        .from(driverReviews)
        .where(
          and(
            eq(driverReviews.driverId, driverId),
            eq(driverReviews.source, "call"),
            eq(driverReviews.deviceId, deviceId),
            gte(driverReviews.createdAt, since),
          ),
        )
        .orderBy(desc(driverReviews.updatedAt))
        .limit(1);
      if (mine) myRecentCallReview = toBookingReviewDTO(mine);
    }

    const payload: DriverReviewsResponse = {
      driverId: driver.id,
      averageRating: Number(driver.averageRating ?? 0),
      reviewCount: Number(driver.reviewCount ?? 0),
      reviews: recentRows.map(toPublicReviewDTO),
      myRecentCallReview,
    };

    return ok(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
