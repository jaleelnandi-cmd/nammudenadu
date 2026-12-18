import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { towns } from "@/db/schema";
import { handleApiError, ok } from "@/lib/api";
import { toTownDTO } from "@/lib/dto";

export const revalidate = 300;

/** GET /api/towns (public) - lists all active towns/villages. */
export async function GET() {
  try {
    const rows = await db
      .select()
      .from(towns)
      .where(eq(towns.isActive, true))
      .orderBy(asc(towns.name));
    return ok({ towns: rows.map(toTownDTO) });
  } catch (err) {
    return handleApiError(err);
  }
}