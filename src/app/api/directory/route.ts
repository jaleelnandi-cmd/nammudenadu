import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { fail, handleApiError, ok } from "@/lib/api";
import { getDirectoryCategory, getDirectorySection } from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";

export const dynamic = "force-dynamic";

/**
 * GET /api/directory?town=<slug|all>&section=<slug>&category=<cat> (public)
 *  - Global categories (government, school, emergency, hospital, hotel):
 *    ALWAYS returned across ALL towns/villages regardless of selected town.
 *  - Town-specific categories (shop):
 *    Filtered strictly by the selected town/village (or all active towns when town=all).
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
        // Town-specific items match selected town, while global items still appear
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
      // Global items appear regardless of town, even if townId is null or linked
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
      .orderBy(asc(directoryListings.name));

    return ok({
      listings: rows.map((r) => toDirectoryListingDTO(r.listing, r.town)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
