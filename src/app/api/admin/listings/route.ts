import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { isGlobalDirectoryCategory } from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { createListingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function ensureListingColumns() {
  await db
    .execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS sort_order integer`)
    .catch(() => null);
  await db
    .execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS photo_url text`)
    .catch(() => null);
  await db
    .execute(sql`ALTER TABLE directory_listings ADD COLUMN IF NOT EXISTS route_map text`)
    .catch(() => null);
}

/** GET /api/admin/listings?townId=&category= */
export async function GET(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    await ensureListingColumns();

    const { searchParams } = new URL(req.url);
    const townIdRaw = searchParams.get("townId");
    const categoryRaw = searchParams.get("category");

    const conditions = [];
    if (townIdRaw && townIdRaw !== "all" && townIdRaw !== "global") {
      const townId = Number(townIdRaw);
      if (Number.isInteger(townId) && townId > 0) {
        conditions.push(eq(directoryListings.townId, townId));
      }
    }
    if (categoryRaw && categoryRaw !== "all") {
      conditions.push(eq(directoryListings.category, categoryRaw));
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
      listings: rows.map((r) => ({
        ...toDirectoryListingDTO(r.listing, r.town),
        photoUrl: r.listing.photoUrl ?? null,
        routeMap: r.listing.routeMap ?? null,
        subCategory: r.listing.subCategory ?? r.listing.serviceType ?? null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** POST /api/admin/listings */
export async function POST(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    await ensureListingColumns();

    const rawBody = (await req.clone().json().catch(() => ({}))) as Record<string, unknown>;
    const data = await parseJson(req, createListingSchema);

    const isGlobal =
      typeof rawBody.isGlobal === "boolean"
        ? rawBody.isGlobal
        : isGlobalDirectoryCategory(data.category);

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

    const subValue =
      typeof rawBody.subCategory === "string" && rawBody.subCategory.trim()
        ? rawBody.subCategory.trim()
        : typeof rawBody.serviceType === "string" && rawBody.serviceType.trim()
          ? rawBody.serviceType.trim()
          : data.serviceType ?? null;

    const photoUrlValue =
      typeof rawBody.photoUrl === "string" && rawBody.photoUrl.trim()
        ? rawBody.photoUrl.trim()
        : null;

    const routeMapValue =
      typeof rawBody.routeMap === "string" && rawBody.routeMap.trim()
        ? rawBody.routeMap.trim()
        : null;

    const [created] = await db
      .insert(directoryListings)
      .values({
        townId: isGlobal ? null : town!.id,
        isGlobal,
        category: data.category,
        subCategory: subValue,
        serviceType: subValue,
        name: data.name,
        address: data.address,
        phone: data.phone,
        notes: data.notes,
        photoUrl: photoUrlValue,
        routeMap: routeMapValue,
        isActive: data.isActive ?? true,
      })
      .returning();

    return ok(
      {
        listing: {
          ...toDirectoryListingDTO(created, town),
          photoUrl: created.photoUrl ?? null,
          routeMap: created.routeMap ?? null,
          subCategory: created.subCategory ?? created.serviceType ?? null,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
