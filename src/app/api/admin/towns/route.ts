import { asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { toTownDTO } from "@/lib/dto";
import { requireAdmin } from "@/lib/guards";
import { createTownSchema, slugifyTown } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** GET /api/admin/towns – all towns (active + inactive) with listing & driver counts. */
export async function GET() {
  try {
    await ensureSeeded();
    await requireAdmin();

    const [rows, listingCounts, driverCounts] = await Promise.all([
      db.select().from(towns).orderBy(asc(towns.name)),
      db
        .select({
          townId: directoryListings.townId,
          cnt: sql<number>`count(*)::int`,
        })
        .from(directoryListings)
        .groupBy(directoryListings.townId),
      db
        .select({
          townId: drivers.townId,
          cnt: sql<number>`count(*)::int`,
        })
        .from(drivers)
        .groupBy(drivers.townId),
    ]);

    const listingMap = new Map(listingCounts.map((r) => [r.townId, r.cnt]));
    const driverMap = new Map(
      driverCounts.filter((r) => r.townId !== null).map((r) => [r.townId!, r.cnt]),
    );

    return ok({
      towns: rows.map((t) => ({
        ...toTownDTO(t),
        listingCount: listingMap.get(t.id) ?? 0,
        driverCount: driverMap.get(t.id) ?? 0,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** POST /api/admin/towns – Add a new town / village dynamically. */
export async function POST(req: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const data = await parseJson(req, createTownSchema);

    let slug = slugifyTown(data.name);
    if (!slug) {
      slug = `town-${Date.now().toString(36)}`;
    }

    const [clash] = await db
      .select({ id: towns.id })
      .from(towns)
      .where(
        sql`lower(${towns.slug}) = ${slug} or lower(${towns.name}) = ${data.name.toLowerCase()}`,
      )
      .limit(1);

    if (clash) {
      throw new ApiError(409, `Town "${data.name}" already exists.`);
    }

    const [created] = await db
      .insert(towns)
      .values({
        name: data.name,
        nameMl: data.nameMl || data.name,
        slug,
        isActive: data.isActive ?? true,
      })
      .returning();

    return ok(
      {
        town: {
          ...toTownDTO(created),
          listingCount: 0,
          driverCount: 0,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
