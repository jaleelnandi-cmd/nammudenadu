import { sql } from "drizzle-orm";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { directorySections } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import {
  getDirectoryCategory,
  getDirectorySection,
  isGlobalDirectoryCategory,
} from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { createListingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * GET /api/directory?town=<slug|all>&section=<slug>&category=<cat> (public)
 */
export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const townSlug = searchParams.get("town")?.trim() || null;
    const sectionSlug = searchParams.get("section")?.trim() || null;
    const categorySlug = searchParams.get("category")?.trim() || null;
    const serviceTypeSlug = searchParams.get("serviceType")?.trim() || null;

    const conditions = [eq(directoryListings.isActive, true)];

    let isGlobalScope = false;

    if (categorySlug) {
      const cat = getDirectoryCategory(categorySlug);
      if (!cat) return fail("Unknown directory category", 400);
      conditions.push(eq(directoryListings.category, cat.slug));
      isGlobalScope = cat.scope === "global";
    } else if (sectionSlug) {
      const section = getDirectorySection(sectionSlug);
      if (!section) return fail("Unknown directory section", 400);
      conditions.push(inArray(directoryListings.category, section.categories));
      isGlobalScope = section.scope === "global";
    }

    if (serviceTypeSlug && serviceTypeSlug !== "all") {
      conditions.push(eq(directoryListings.serviceType, serviceTypeSlug));
    }

    if (!isGlobalScope) {
      if (townSlug && townSlug !== "all") {
        conditions.push(
          or(
            eq(directoryListings.isGlobal, true),
            and(eq(towns.isActive, true), eq(towns.slug, townSlug)),
          )!,
        );
      } else {
        conditions.push(
          or(eq(directoryListings.isGlobal, true), eq(towns.isActive, true))!,
        );
      }
    } else {
      conditions.push(
        or(
          eq(directoryListings.isGlobal, true),
          isNull(directoryListings.townId),
          eq(towns.isActive, true),
        )!,
      );
    }

    const rows = await db
      .select({ listing: directoryListings, town: towns })
      .from(directoryListings)
      .leftJoin(towns, eq(directoryListings.townId, towns.id))
      .where(and(...conditions))
      .orderBy(sql`CASE WHEN ("directory_listings"."sort_order" IS NULL) THEN 1 ELSE 0 END ASC, "directory_listings"."sort_order" ASC NULLS LAST`, asc(directoryListings.name));

    return ok({
      listings: rows.map((r) => toDirectoryListingDTO(r.listing, r.town)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/directory (public submission -> saved as pending approval isActive: false
 * so admin can approve or remove in /admin)
 */
export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const data = await parseJson(req, createListingSchema);

    const isGlobal = isGlobalDirectoryCategory(data.category);
    let town: typeof towns.$inferSelect | null = null;

    if (!isGlobal) {
      let resolvedTownId = data.townId ?? null;
      if (!resolvedTownId) {
        const [firstTown] = await db
          .select()
          .from(towns)
          .where(eq(towns.isActive, true))
          .limit(1);
        resolvedTownId = firstTown?.id ?? null;
      }

      if (!resolvedTownId) {
        throw new ApiError(400, "Please select a town/village.");
      }

      const [found] = await db
        .select()
        .from(towns)
        .where(eq(towns.id, resolvedTownId))
        .limit(1);

      if (!found) {
        throw new ApiError(404, "Selected town/village was not found.");
      }
      town = found;
    }

    await db
      .execute(sql`
        ALTER TABLE directory_listings
          ADD COLUMN IF NOT EXISTS service_type text,
          ADD COLUMN IF NOT EXISTS sub_category text,
          ADD COLUMN IF NOT EXISTS is_global boolean NOT NULL DEFAULT false,
          ADD COLUMN IF NOT EXISTS sort_order integer
      `)
      .catch(() => null);

    const vehicleSlugs = new Set([
      "auto",
      "car",
      "goods",
      "goods-vehicle",
      "traveller",
      "bus",
      "vehicle",
      "vehicles",
      "taxi",
      "lorry",
      "three-wheeler",
      "two-wheeler",
    ]);
    const rawCat = data.category.trim().toLowerCase();
    const isVehicleCategory = vehicleSlugs.has(rawCat);
    const knownDbCategories = new Set([
      "vehicles",
      "shop",
      "shops",
      "service",
      "services",
      "emergency",
      "hospital",
      "school",
      "office",
      "transport",
      "other",
      "general",
    ]);

    const primaryDbCategory = isVehicleCategory
      ? "vehicles"
      : knownDbCategories.has(rawCat)
        ? rawCat
        : "service";

    const resolvedServiceType =
      data.serviceType ??
      (isVehicleCategory
        ? data.category
        : primaryDbCategory === "service" || !knownDbCategories.has(rawCat)
          ? data.category
          : null);

    const tags = [
      isVehicleCategory ? `[SUB:${data.category}]` : "",
      !isVehicleCategory && !knownDbCategories.has(rawCat) ? `[CAT:${data.category}]` : "",
    ].filter(Boolean);

    const existingNotes = data.notes ?? "";
    const mergedTags = tags.filter((t) => !existingNotes.includes(t));
    const resolvedNotes =
      [...mergedTags, existingNotes].filter(Boolean).join(" ").trim() || null;

    const fallbackCandidates = [
      primaryDbCategory,
      "service",
      "shop",
      "vehicles",
      "other",
    ].filter((v, i, arr) => arr.indexOf(v) === i);

    let created: typeof directoryListings.$inferSelect | null = null;
    let lastEnumErr: unknown = null;

    for (const candidateCat of fallbackCandidates) {
      try {
        const [row] = await db
          .insert(directoryListings)
          .values({
            townId: isGlobal ? null : town!.id,
            isGlobal,
            category: candidateCat,
            subCategory: resolvedServiceType,
            serviceType: resolvedServiceType,
            name: data.name,
            address: data.address || "Nandi Bazar",
            phone: data.phone,
            notes: resolvedNotes,
            // Pending admin approval by default so admin can approve or remove
            isActive: false,
          })
          .returning();
        created = row;
        break;
      } catch (insertErr) {
        const pgInsertErr = insertErr as { code?: string; cause?: { code?: string } };
        const insertCode = pgInsertErr?.code || pgInsertErr?.cause?.code || "";
        if (insertCode === "22P02") {
          lastEnumErr = insertErr;
          continue;
        }
        throw insertErr;
      }
    }

    if (!created) {
      throw lastEnumErr ?? new ApiError(400, "Could not save listing category.");
    }

    let dto: ReturnType<typeof toDirectoryListingDTO> | null = null;
    try {
      dto = toDirectoryListingDTO(created, town);
    } catch {
      dto = null;
    }

    return ok(
      {
        ok: true,
        pendingApproval: true,
        id: created.id,
        listing: dto ?? {
          id: created.id,
          name: created.name,
          phone: created.phone,
          address: created.address,
          category: created.category,
          isActive: created.isActive,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[POST /api/directory]", err);
    const pgErr = err as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    const code = pgErr?.code || pgErr?.cause?.code || "";
    const detail = pgErr?.cause?.message || pgErr?.message || "";
    if (code === "23505") {
      return fail("ഈ നമ്പർ / എൻട്രി ഇതിനകം ലിസ്റ്റിലുണ്ട്.", 409);
    }
    if (code === "23502" || code === "22P02" || code === "23503") {
      return fail(`ഡാറ്റാബേസ് വാലിഡേഷൻ പിശക് (${code}): ${detail}`, 400);
    }
    return handleApiError(err);
  }
}

