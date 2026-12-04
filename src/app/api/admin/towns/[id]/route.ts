import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { towns } from "@/db/schema";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import { toTownDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { updateTownSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid town id");
  return id;
}

/** PATCH /api/admin/towns/:id – edit town name, Malayalam label, or active status. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const data = await parseJson(req, updateTownSchema);

    if (data.name) {
      const [clash] = await db
        .select({ id: towns.id })
        .from(towns)
        .where(
          and(
            sql`lower(${towns.name}) = ${data.name.toLowerCase()}`,
            ne(towns.id, id),
          ),
        )
        .limit(1);
      if (clash) throw new ApiError(409, "Another town already uses this name.");
    }

    const patch: Partial<typeof towns.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) patch.name = data.name;
    if (data.nameMl !== undefined) patch.nameMl = data.nameMl;
    if (data.isActive !== undefined) patch.isActive = data.isActive;

    const [updated] = await db
      .update(towns)
      .set(patch)
      .where(eq(towns.id, id))
      .returning();

    if (!updated) return fail("Town not found", 404);
    return ok({ town: toTownDTO(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

/** DELETE /api/admin/towns/:id – removes town (directory listings cascade, drivers/bookings keep null). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = parseId((await params).id);
    const [deleted] = await db
      .delete(towns)
      .where(eq(towns.id, id))
      .returning({ id: towns.id });
    if (!deleted) return fail("Town not found", 404);
    return ok({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
