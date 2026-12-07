import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { directoryListings, directorySections, drivers, towns } from "@/db/schema";
import { handleApiError } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();

    const [townRows, listingRows, driverRows, sectionRows] = await Promise.all([
      db.select().from(towns).orderBy(asc(towns.id)),
      db.select().from(directoryListings).orderBy(asc(directoryListings.id)),
      db.select().from(drivers).orderBy(asc(drivers.id)),
      db.select().from(directorySections).orderBy(asc(directorySections.id)).catch(() => []),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      counts: {
        towns: townRows.length,
        listings: listingRows.length,
        drivers: driverRows.length,
        sections: sectionRows.length,
      },
      data: {
        towns: townRows,
        listings: listingRows,
        drivers: driverRows,
        sections: sectionRows,
      },
    };

    const dateTag = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="nammudenadu-backup-${dateTag}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
