import { eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import { isGlobalDirectoryCategory } from "@/lib/directory";
import { toDirectoryListingDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { updateListingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid listing id");
  return id;
}

/** PATCH /api/admin/listings/:id – edit listing details or toggle active. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const data = await parseJson(req, updateListingSchema);

    const [existing] = await db
      .select()
      .from(directoryListings)
      .where(eq(directoryListings.id, id))
      .limit(1);

    if (!existing) return fail("Listing not found", 404);

    const nextCategory = data.category ?? existing.category;
    const nextIsGlobal = isGlobalDirectoryCategory(nextCategory);
    const nextTownId = nextIsGlobal
      ? null
      : data.townId !== undefined
        ? data.townId
        : existing.townId;

    if (!nextIsGlobal && !nextTownId) {
      throw new ApiError(400, "Shops must be assigned to a specific town/village.");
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
      nextCategory === "service"
        ? data.serviceType !== undefined
          ? data.serviceType
          : existing.serviceType
        : null;

    if (nextCategory === "service" && !nextServiceType) {
      throw new ApiError(400, "Please select a service type for Services.");
    }

    const patch: Partial<typeof directoryListings.$inferInsert> = {
      updatedAt: new Date(),
      isGlobal: nextIsGlobal,
      townId: nextTownId,
      serviceType: nextServiceType,
    };
    if (data.category !== undefined) patch.category = data.category;
    if (data.name !== undefined) patch.name = data.name;
    if (data.address !== undefined) patch.address = data.address;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.notes !== undefined) patch.notes = data.notes;
    if (data.isActive !== undefined) patch.isActive = data.isActive;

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
    return handleApiError(err);
  }
}
