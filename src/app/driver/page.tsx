import type { Metadata } from "next";
import { eq } from "drizzle-orm";

import { DriverShellGuard } from "@/components/DriverShellGuard";
import { db } from "@/db";
import { towns } from "@/db/schema";
import { getCurrentDriver } from "@/lib/auth";

export const metadata: Metadata = { title: "Driver Dashboard" };
export const dynamic = "force-dynamic";

/** Protected route: resolved via session cookie on SSR or Bearer token fallback. */
export default async function DriverDashboardPage() {
  const driver = await getCurrentDriver();

  let driverTown: { name: string; nameMl: string } | null = null;
  if (driver?.townId) {
    const [found] = await db
      .select({ name: towns.name, nameMl: towns.nameMl })
      .from(towns)
      .where(eq(towns.id, driver.townId))
      .limit(1);
    if (found) driverTown = found;
  }

  return (
    <DriverShellGuard
      initialDriver={
        driver
          ? {
              id: driver.id,
              name: driver.name,
              mobile: driver.mobile,
              vehicleNumber: driver.vehicleNumber,
              vehicleNotes: driver.vehicleNotes,
              vehicleCategory: driver.vehicleCategory,
              townId: driver.townId ?? null,
              townName: driverTown?.name ?? null,
              townNameMl: driverTown?.nameMl ?? null,
              averageRating: Number(driver.averageRating ?? 0),
              reviewCount: Number(driver.reviewCount ?? 0),
              isActive: driver.isActive,
            }
          : null
      }
    />
  );
}
