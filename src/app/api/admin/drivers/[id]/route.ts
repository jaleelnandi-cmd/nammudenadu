import { and, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import { toDriverAdminDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { updateDriverSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid driver id");
  return id;
}

/** PATCH /api/admin/drivers/:id – edit details / toggle active / town. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const data = await parseJson(req, updateDriverSchema);

    if (data.mobile) {
      const [clash] = await db
        .select({ id: drivers.id })
        .from(drivers)
        .where(and(eq(drivers.mobile, data.mobile), ne(drivers.id, id)))
        .limit(1);
      if (clash) {
        throw new ApiError(409, "Another driver already uses this mobile number.");
      }
    }

    if (data.townId !== undefined && data.townId !== null) {
      const [townExists] = await db
        .select({ id: towns.id })
        .from(towns)
        .where(eq(towns.id, data.townId))
        .limit(1);
      if (!townExists) throw new ApiError(404, "Selected town/village not found.");
    }

    const patch: Partial<typeof drivers.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) patch.name = data.name;
    if (data.mobile !== undefined) patch.mobile = data.mobile;
    if (data.vehicleCategory !== undefined) patch.vehicleCategory = data.vehicleCategory;
    if (data.townId !== undefined) patch.townId = data.townId;
    if (data.vehicleNumber !== undefined) patch.vehicleNumber = data.vehicleNumber;
    if (data.vehicleNotes !== undefined) patch.vehicleNotes = data.vehicleNotes;
    if (data.isActive !== undefined) patch.isActive = data.isActive;

    const [updated] = await db
      .update(drivers)
      .set(patch)
      .where(eq(drivers.id, id))
      .returning();

    if (!updated) return fail("Driver not found", 404);

    let town: { name: string; nameMl: string } | null = null;
    if (updated.townId) {
      const [found] = await db
        .select({ name: towns.name, nameMl: towns.nameMl })
        .from(towns)
        .where(eq(towns.id, updated.townId))
        .limit(1);
      if (found) town = found;
    }

    return ok({ driver: toDriverAdminDTO(updated, town) });
  } catch (err) {
    return handleApiError(err);
  }
}

/** DELETE /api/admin/drivers/:id – bookings keep history (driver_id -> null). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);

    const [deleted] = await db
      .delete(drivers)
      .where(eq(drivers.id, id))
      .returning({ id: drivers.id });

    if (!deleted) return fail("Driver not found", 404);
    return ok({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
