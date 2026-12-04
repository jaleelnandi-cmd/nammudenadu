import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { fail, handleApiError, ok } from "@/lib/api";
import { isVehicleCategory } from "@/lib/categories";
import { toDriverContact } from "@/lib/dto";

export const dynamic = "force-dynamic";

/**
 * GET /api/drivers?category=auto&town=<slug|all>  (public driver directory)
 * Lists ACTIVE drivers for a category (optionally filtered by town) with contact & star ratings.
 */
export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") ?? "";
    const townSlug = searchParams.get("town")?.trim() || null;

    if (!isVehicleCategory(category)) {
      return fail("Unknown vehicle category", 400);
    }

    const conditions = [
      eq(drivers.vehicleCategory, category),
      eq(drivers.isActive, true),
    ];

    if (townSlug && townSlug !== "all") {
      conditions.push(eq(towns.slug, townSlug));
    }

    const rows = await db
      .select({
        driver: {
          id: drivers.id,
          name: drivers.name,
          mobile: drivers.mobile,
          vehicleNumber: drivers.vehicleNumber,
          vehicleNotes: drivers.vehicleNotes,
          vehicleCategory: drivers.vehicleCategory,
          townId: drivers.townId,
          averageRating: drivers.averageRating,
          reviewCount: drivers.reviewCount,
        },
        town: {
          name: towns.name,
          nameMl: towns.nameMl,
        },
      })
      .from(drivers)
      .leftJoin(towns, eq(drivers.townId, towns.id))
      .where(and(...conditions))
      .orderBy(asc(drivers.name));

    return ok({
      drivers: rows.map((r) => toDriverContact(r.driver, r.town)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
