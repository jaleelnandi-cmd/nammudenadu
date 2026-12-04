import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { drivers } from "@/db/schema";
import { ApiError, fail, handleApiError, ok, parseJson } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { toDriverAdminDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { resetPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/drivers/:id/password  Body: { password }
 * Resets the driver's password AND bumps session_version so every device that
 * was auto-logged-in with the old credentials must sign in again.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid driver id");
    const { password } = await parseJson(req, resetPasswordSchema);

    const [updated] = await db
      .update(drivers)
      .set({
        passwordHash: await hashPassword(password),
        sessionVersion: sql`${drivers.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(drivers.id, id))
      .returning();

    if (!updated) return fail("Driver not found", 404);
    return ok({ driver: toDriverAdminDTO(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}
