import { and, desc, eq, gte, or } from "drizzle-orm";

import { db } from "@/db";
import { bookings, driverCalls, driverReviews, drivers } from "@/db/schema";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { toBookingReviewDTO } from "@/lib/dto";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { recalculateDriverRating } from "@/lib/reviews";
import { submitReviewSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/reviews  (public)
 * Allows a customer who booked a trip (`source: "booking"`) or called a driver
 * (`source: "call"`) to submit a 1..5 star rating and optional short review.
 *
 * Anti-duplicate & edge-case guarantees:
 *  - Booking reviews: keyed by the unguessable `bookingId` UUID. Only allowed
 *    once a driver has accepted (`locked`) or finished (`completed`) the trip.
 *    Re-submitting on the same `bookingId` updates the existing review instead
 *    of creating duplicate rows.
 *  - Call reviews: linked to a concrete `driver_calls` record (`callId`), the
 *    driver, and the customer (`customerMobile` / `deviceId`). Re-submitting
 *    for the same `callId` or from the same customer/device within 24 hours
 *    updates the existing call review rather than inflating the count.
 *  - Driver `averageRating` and `reviewCount` are recalculated atomically in
 *    the same transaction.
 */
export async function POST(req: Request) {
  try {
    if (!checkRateLimit(`review:${clientKey(req)}`, 20, 15 * 60 * 1000)) {
      throw new ApiError(
        429,
        "Too many rating submissions. Please wait a few minutes and try again.",
      );
    }

    const input = await parseJson(req, submitReviewSchema);

    if (input.source === "booking") {
      const result = await db.transaction(async (tx) => {
        const [booking] = await tx
          .select()
          .from(bookings)
          .where(eq(bookings.id, input.bookingId))
          .limit(1);

        if (!booking) {
          throw new ApiError(404, "Booking not found.");
        }
        if (
          !booking.driverId ||
          (booking.status !== "locked" && booking.status !== "completed")
        ) {
          throw new ApiError(
            400,
            "You can rate the driver once they have accepted or completed your trip.",
          );
        }

        const driverId = booking.driverId;
        const now = new Date();

        const [existing] = await tx
          .select()
          .from(driverReviews)
          .where(eq(driverReviews.bookingId, booking.id))
          .limit(1);

        let saved;
        let updated = false;

        if (existing) {
          updated = true;
          [saved] = await tx
            .update(driverReviews)
            .set({
              driverId,
              rating: input.rating,
              comment: input.comment,
              deviceId: input.deviceId ?? existing.deviceId,
              updatedAt: now,
            })
            .where(eq(driverReviews.id, existing.id))
            .returning();
        } else {
          [saved] = await tx
            .insert(driverReviews)
            .values({
              driverId,
              source: "booking",
              bookingId: booking.id,
              callId: null,
              customerMobile: booking.customerMobile,
              customerName: booking.customerName,
              deviceId: input.deviceId,
              rating: input.rating,
              comment: input.comment,
            })
            .returning();
        }

        const stats = await recalculateDriverRating(tx, driverId);
        // If the driver changed on an edge-case admin edit, also refresh old driver
        if (existing && existing.driverId !== driverId) {
          await recalculateDriverRating(tx, existing.driverId);
        }

        return { saved, stats, updated, driverId };
      });

      return ok(
        {
          review: toBookingReviewDTO(result.saved),
          driverStats: {
            driverId: result.driverId,
            ...result.stats,
          },
          updated: result.updated,
        },
        { status: result.updated ? 200 : 201 },
      );
    }

    // source === "call"
    const result = await db.transaction(async (tx) => {
      const [driver] = await tx
        .select({
          id: drivers.id,
          mobile: drivers.mobile,
          isActive: drivers.isActive,
        })
        .from(drivers)
        .where(eq(drivers.id, input.driverId))
        .limit(1);

      if (!driver || !driver.isActive) {
        throw new ApiError(404, "Driver not found.");
      }
      if (driver.mobile === input.customerMobile) {
        throw new ApiError(
          400,
          "Drivers cannot submit a customer rating using their own mobile number.",
        );
      }

      const now = new Date();
      let resolvedCallId: string | null = null;

      if (input.callId) {
        const [callRow] = await tx
          .select()
          .from(driverCalls)
          .where(
            and(
              eq(driverCalls.id, input.callId),
              eq(driverCalls.driverId, driver.id),
            ),
          )
          .limit(1);

        if (callRow) {
          resolvedCallId = callRow.id;
          if (!callRow.customerMobile || !callRow.customerName) {
            await tx
              .update(driverCalls)
              .set({
                customerMobile: input.customerMobile,
                customerName: input.customerName ?? callRow.customerName,
                deviceId: input.deviceId ?? callRow.deviceId,
              })
              .where(eq(driverCalls.id, callRow.id));
          }
        }
      }

      // Check for an existing call review by callId OR within 24h by same customer/device
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const matchPredicates = [
        and(
          eq(driverReviews.driverId, driver.id),
          eq(driverReviews.source, "call"),
          eq(driverReviews.customerMobile, input.customerMobile),
          gte(driverReviews.createdAt, since24h),
        ),
      ];
      if (resolvedCallId) {
        matchPredicates.unshift(eq(driverReviews.callId, resolvedCallId));
      }
      if (input.deviceId) {
        matchPredicates.push(
          and(
            eq(driverReviews.driverId, driver.id),
            eq(driverReviews.source, "call"),
            eq(driverReviews.deviceId, input.deviceId),
            gte(driverReviews.createdAt, since24h),
          ),
        );
      }

      const [existing] = await tx
        .select()
        .from(driverReviews)
        .where(
          matchPredicates.length === 1
            ? matchPredicates[0]
            : or(...matchPredicates),
        )
        .orderBy(desc(driverReviews.updatedAt))
        .limit(1);

      // Ensure every call rating is linked to a driver_calls record
      if (!resolvedCallId) {
        if (existing?.callId) {
          resolvedCallId = existing.callId;
        } else {
          const [createdCall] = await tx
            .insert(driverCalls)
            .values({
              driverId: driver.id,
              customerMobile: input.customerMobile,
              customerName: input.customerName,
              deviceId: input.deviceId,
            })
            .returning({ id: driverCalls.id });
          resolvedCallId = createdCall.id;
        }
      }

      let saved;
      let updated = false;

      if (existing) {
        updated = true;
        [saved] = await tx
          .update(driverReviews)
          .set({
            rating: input.rating,
            comment: input.comment,
            customerMobile: input.customerMobile,
            customerName: input.customerName ?? existing.customerName,
            deviceId: input.deviceId ?? existing.deviceId,
            callId: existing.callId ?? resolvedCallId,
            updatedAt: now,
          })
          .where(eq(driverReviews.id, existing.id))
          .returning();
      } else {
        [saved] = await tx
          .insert(driverReviews)
          .values({
            driverId: driver.id,
            source: "call",
            bookingId: null,
            callId: resolvedCallId,
            customerMobile: input.customerMobile,
            customerName: input.customerName,
            deviceId: input.deviceId,
            rating: input.rating,
            comment: input.comment,
          })
          .returning();
      }

      const stats = await recalculateDriverRating(tx, driver.id);
      return { saved, stats, updated, driverId: driver.id, callId: resolvedCallId };
    });

    return ok(
      {
        review: toBookingReviewDTO(result.saved),
        callId: result.callId,
        driverStats: {
          driverId: result.driverId,
          ...result.stats,
        },
        updated: result.updated,
      },
      { status: result.updated ? 200 : 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
