import { eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ApiError, fail, handleApiError, ok } from "@/lib/api";
import { isGlobalDirectoryCategory, SERVICE_TYPE_SLUGS } from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { updateListingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const VEHICLE_SLUGS = new Set([
  "auto",
  "car",
  "goods",
  "goods-vehicle",
  "traveller",
  "bus",
  "vehicle",
  "taxi",
  "lorry",
  "three-wheeler",
  "two-wheeler",
]);

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid listing id");
  return id;
}

function upsertSubTag(notes: string | null | undefined, subSlug: string | null | undefined): string | null {
  const base = (notes ?? "").replace(/\[SUB:[^\]]+\]/gi, "").trim();
  if (!subSlug) return base || null;
  const tag = `[SUB:${subSlug}]`;
  return base ? `${tag} ${base}` : tag;
}

/** PATCH /api/admin/listings/:id - edit listing details, move category/town, or toggle active. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const rawBody = (await req.clone().json().catch(() => ({}))) as Record<string, unknown>;

    const rawCategory = typeof rawBody.category === "string" ? rawBody.category.trim().toLowerCase() : undefined;
    const isMovingToVehicle = rawCategory ? VEHICLE_SLUGS.has(rawCategory) : false;

    const sanitizedBody: Record<string, unknown> = { ...rawBody };
    if (isMovingToVehicle && rawCategory) {
      sanitizedBody.category = "service";
      if (!sanitizedBody.serviceType) {
        sanitizedBody.serviceType = rawCategory;
      }
      if (rawBody.isGlobal === undefined) {
        sanitizedBody.isGlobal = false;
      }
    }

    if (
      typeof sanitizedBody.serviceType === "string" &&
      !isMovingToVehicle &&
      !SERVICE_TYPE_SLUGS.includes(sanitizedBody.serviceType as (typeof SERVICE_TYPE_SLUGS)[number])
    ) {
      sanitizedBody.serviceType = null;
    }

    const parsed = updateListingSchema.safeParse(sanitizedBody);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
      throw new ApiError(400, `${path}${issue?.message ?? "Invalid listing update payload"}`);
    }
    const data = parsed.data;

    const [existing] = await db
      .select()
      .from(directoryListings)
      .where(eq(directoryListings.id, id))
      .limit(1);

    if (!existing) return fail("Listing not found", 404);

    const effectiveCategory = data.category ?? existing.category;
    const nextIsGlobal =
      typeof rawBody.isGlobal === "boolean"
        ? rawBody.isGlobal
        : isMovingToVehicle
          ? false
          : isGlobalDirectoryCategory(effectiveCategory);

    let nextTownId = nextIsGlobal
      ? null
      : data.townId !== undefined
        ? data.townId
        : existing.townId;

    if (!nextIsGlobal && !nextTownId) {
      const [firstTown] = await db.select({ id: towns.id }).from(towns).limit(1);
      nextTownId = firstTown?.id ?? null;
    }

    if (!nextIsGlobal && !nextTownId) {
      throw new ApiError(400, "Please select a town/village for this listing.");
    }

    if (nextTownId !== null) {
      const [town] = await db
        .select({ id: towns.id })
        .from(towns)
        .where(eq(towns.id, nextTownId))
        .limit(1);
      if (!town) throw new ApiError(404, "Selected town/village not found.");
    }

    const nextServiceType =
      data.serviceType !== undefined
        ? data.serviceType
        : effectiveCategory === "service"
          ? existing.serviceType
          : null;

    const patch: Partial<typeof directoryListings.$inferInsert> = {
      updatedAt: new Date(),
      isGlobal: nextIsGlobal,
      townId: nextTownId,
      serviceType: nextServiceType,
    };

    const rawSubSlug =
      typeof rawBody.subCategory === "string"
        ? rawBody.subCategory.trim()
        : typeof rawBody.serviceType === "string"
          ? rawBody.serviceType.trim()
          : undefined;

    if (isMovingToVehicle && rawCategory) {
      patch.notes = upsertSubTag(data.notes !== undefined ? data.notes : existing.notes, rawCategory);
    } else if (rawSubSlug !== undefined) {
      patch.notes = upsertSubTag(
        data.notes !== undefined ? data.notes : existing.notes,
        rawSubSlug || null,
      );
    } else if (data.notes !== undefined) {
      patch.notes = data.notes;
    }

    if (data.category !== undefined) patch.category = data.category;
    if (data.name !== undefined) patch.name = data.name;
    if (data.address !== undefined) patch.address = data.address;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.isActive !== undefined) patch.isActive = data.isActive;
    if (data.sortOrder !== undefined) patch.sortOrder = data.sortOrder;

    const [updated] = await db
      .update(directoryListings)
      .set(patch)
      .where(eq(directoryListings.id, id))
      .returning();

    let town: typeof towns.$inferSelect | null = null;
    if (updated.townId) {
      const [found] = await db
        .select()
        .from(towns)
        .where(eq(towns.id, updated.townId))
        .limit(1);
      if (found) town = found;
    }

    return ok({
      listing: toDirectoryListingDTO(updated, town),
    });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    const code = pgErr?.code ?? pgErr?.cause?.code;
    console.error("[admin/listings/patch] error", {
      code,
      message: pgErr?.message,
      causeCode: pgErr?.cause?.code,
      causeMessage: pgErr?.cause?.message,
    });
    if (code === "22P02" || code === "23503" || code === "23505") {
      return fail(pgErr?.cause?.message ?? pgErr?.message ?? "Database constraint error.", 400);
    }
    return handleApiError(err);
  }
}

/** DELETE /api/admin/listings/:id */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const [deleted] = await db
      .delete(directoryListings)
      .where(eq(directoryListings.id, id))
      .returning({ id: directoryListings.id });
    if (!deleted) return fail("Listing not found", 404);
    return ok({ ok: true });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    const code = pgErr?.code ?? pgErr?.cause?.code;
    console.error("[admin/listings/patch] error", {
      code,
      message: pgErr?.message,
      causeCode: pgErr?.cause?.code,
      causeMessage: pgErr?.cause?.message,
    });
    if (code === "22P02" || code === "23503" || code === "23505") {
      return fail(pgErr?.cause?.message ?? pgErr?.message ?? "Database constraint error.", 400);
    }
    return handleApiError(err);
  }
}