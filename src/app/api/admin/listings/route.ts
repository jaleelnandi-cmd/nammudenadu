import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { getDirectoryCategory, isGlobalDirectoryCategory } from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { createListingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** GET /api/admin/listings?townId=&category= – all directory listings (global + town-specific). */
export async function GET(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    await db.execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS sort_order integer`).catch(() => null);
    const { searchParams } = new URL(req.url);
    const townIdRaw = searchParams.get("townId");
    const categoryRaw = searchParams.get("category");

    const conditions = [];
    if (townIdRaw) {
      const townId = Number(townIdRaw);
      if (Number.isInteger(townId) && townId > 0) {
        conditions.push(eq(directoryListings.townId, townId));
      }
    }
    if (categoryRaw) {
      const cat = getDirectoryCategory(categoryRaw);
      if (cat) conditions.push(eq(directoryListings.category, cat.slug));
    }

    const rows = await db
      .select({ listing: directoryListings, town: towns })
      .from(directoryListings)
      .leftJoin(towns, eq(directoryListings.townId, towns.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(
        sql`CASE WHEN ${directoryListings.sortOrder} IS NULL THEN 1 ELSE 0 END ASC, ${directoryListings.sortOrder} ASC NULLS LAST`,
        asc(directoryListings.category),
        asc(directoryListings.name),
      );

    return ok({
      listings: rows.map((r) => toDirectoryListingDTO(r.listing, r.town)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/admin/listings
 *  - Global categories (government, school, emergency, hospital, hotel):
 *    saved with isGlobal = true and townId = null (appears across ALL towns).
 *  - Town-specific category (shop):
 *    saved with isGlobal = false and linked to the chosen townId.
 */
export async function POST(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    await db.execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS sort_order integer`).catch(() => null);
    const data = await parseJson(req, createListingSchema);

    const isGlobal = isGlobalDirectoryCategory(data.category);
    let town: typeof towns.$inferSelect | null = null;

    if (!isGlobal) {
      if (!data.townId) {
        throw new ApiError(400, "Shops must be assigned to a specific town/village.");
      }
      const [found] = await db
        .select()
        .from(towns)
        .where(eq(towns.id, data.townId))
        .limit(1);
      if (!found) {
        throw new ApiError(404, "Selected town/village was not found.");
      }
      town = found;
    }

    const [created] = await db
      .insert(directoryListings)
      .values({
        townId: isGlobal ? null : town!.id,
        isGlobal,
        category: data.category,
        serviceType: data.category === "service" ? data.serviceType : null,
        name: data.name,
        address: data.address,
        phone: data.phone,
        notes: data.notes,
        isActive: data.isActive ?? true,
      })
      .returning();

    return ok(
      { listing: toDirectoryListingDTO(created, town) },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
