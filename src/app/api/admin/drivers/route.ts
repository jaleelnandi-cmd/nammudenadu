import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { isVehicleCategory } from "@/lib/categories";
import { toDriverAdminDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { createDriverSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** GET /api/admin/drivers?category=auto – all drivers (active + inactive). */
export async function GET(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");

    const rows = await db
      .select({ driver: drivers, town: towns })
      .from(drivers)
      .leftJoin(towns, eq(drivers.townId, towns.id))
      .where(
        category && isVehicleCategory(category)
          ? eq(drivers.vehicleCategory, category)
          : undefined,
      )
      .orderBy(asc(drivers.vehicleCategory), asc(drivers.name));

    return ok({
      drivers: rows.map((r) => toDriverAdminDTO(r.driver, r.town)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** POST /api/admin/drivers – Add New Driver (admin issues the credentials). */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const data = await parseJson(req, createDriverSchema);

    const [existing] = await db
      .select({ id: drivers.id })
      .from(drivers)
      .where(eq(drivers.mobile, data.mobile))
      .limit(1);
    if (existing) {
      throw new ApiError(409, "A driver with this mobile number already exists.");
    }

    let town: { id: number; name: string; nameMl: string } | null = null;
    if (data.townId) {
      const [found] = await db
        .select({ id: towns.id, name: towns.name, nameMl: towns.nameMl })
        .from(towns)
        .where(eq(towns.id, data.townId))
        .limit(1);
      if (!found) throw new ApiError(404, "Selected town/village not found.");
      town = found;
    }

    const [created] = await db
      .insert(drivers)
      .values({
        name: data.name,
        mobile: data.mobile,
        passwordHash: await hashPassword(data.password),
        vehicleCategory: data.vehicleCategory,
        townId: town?.id ?? null,
        vehicleNumber: data.vehicleNumber,
        vehicleNotes: data.vehicleNotes,
        isActive: data.isActive ?? true,
      })
      .returning();

    return ok({ driver: toDriverAdminDTO(created, town) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
