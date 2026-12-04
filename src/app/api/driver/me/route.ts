import { eq } from "drizzle-orm";

import { db } from "@/db";
import { towns } from "@/db/schema";
import { fail, ok } from "@/lib/api";
import { getCurrentDriver } from "@/lib/auth";
import { toDriverContact } from "@/lib/dto";

export const dynamic = "force-dynamic";

/** GET /api/driver/me – returns the auto-logged-in driver (or 401). */
export async function GET() {
  const driver = await getCurrentDriver();
  if (!driver) return fail("Not logged in", 401);

  let town: { name: string; nameMl: string } | null = null;
  if (driver.townId) {
    const [found] = await db
      .select({ name: towns.name, nameMl: towns.nameMl })
      .from(towns)
      .where(eq(towns.id, driver.townId))
      .limit(1);
    if (found) town = found;
  }

  return ok({
    driver: {
      ...toDriverContact(driver, town),
      isActive: driver.isActive,
    },
  });
}
