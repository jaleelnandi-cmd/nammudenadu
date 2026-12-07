import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  directoryListings,
  directorySections,
  towns,
} from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const [allListings, allTowns, allSections] = await Promise.all([
      db.select().from(directoryListings),
      db.select().from(towns),
      db.select().from(directorySections),
    ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      version: 1,
      data: {
        listings: allListings,
        towns: allTowns,
        sections: allSections,
      },
    });
  } catch (err) {
    console.error("Backup export error:", err);
    return NextResponse.json(
      { error: "Failed to export backup data." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const payload = body?.data ?? body;

    if (!payload || typeof payload !== "object") {
      return NextResponse.json(
        { error: "Invalid backup JSON format." },
        { status: 400 },
      );
    }

    const sectionsList = Array.isArray(payload.sections) ? payload.sections : [];
    const townsList = Array.isArray(payload.towns) ? payload.towns : [];
    const listingsList = Array.isArray(payload.listings) ? payload.listings : [];

    let restoredSections = 0;
    let restoredTowns = 0;
    let restoredListings = 0;

    for (const sec of sectionsList) {
      if (!sec?.slug) continue;
      const existing = await db
        .select()
        .from(directorySections)
        .where(eq(directorySections.slug, String(sec.slug)));

      const values = {
        slug: String(sec.slug),
        parentSlug: sec.parentSlug ? String(sec.parentSlug) : null,
        title: String(sec.title || sec.slug),
        titleMl: String(sec.titleMl || ""),
        emoji: String(sec.emoji || "📁"),
        isTownSpecific: Boolean(sec.isTownSpecific),
        sortOrder: Number(sec.sortOrder ?? 0),
        isActive: sec.isActive === undefined ? true : Boolean(sec.isActive),
      };

      if (existing.length > 0) {
        await db
          .update(directorySections)
          .set(values)
          .where(eq(directorySections.id, existing[0].id));
      } else {
        await db.insert(directorySections).values(values);
      }
      restoredSections++;
    }

    for (const t of townsList) {
      if (!t?.slug) continue;
      const existing = await db
        .select()
        .from(towns)
        .where(eq(towns.slug, String(t.slug)));

      const values = {
        slug: String(t.slug),
        name: String(t.name || t.slug),
        nameMl: String(t.nameMl || t.malayalam || ""),
        isActive: t.isActive === undefined ? true : Boolean(t.isActive),
      };

      if (existing.length > 0) {
        await db.update(towns).set(values).where(eq(towns.id, existing[0].id));
      } else {
        await db.insert(towns).values(values);
      }
      restoredTowns++;
    }

    for (const item of listingsList) {
      if (!item?.name && !item?.phone) continue;
      const values = {
        townSlug: String(item.townSlug || "nandi"),
        category: String(item.category || "shops"),
        subCategory: item.subCategory ? String(item.subCategory) : "",
        name: String(item.name || "Unnamed"),
        malayalam: item.malayalam ? String(item.malayalam) : "",
        phone: String(item.phone || ""),
        secondaryPhone: item.secondaryPhone ? String(item.secondaryPhone) : "",
        address: item.address ? String(item.address) : "",
        notes: item.notes ? String(item.notes) : "",
        serviceType: item.serviceType ? String(item.serviceType) : "",
        isFeatured: Boolean(item.isFeatured),
        isActive: item.isActive === undefined ? true : Boolean(item.isActive),
      };

      if (item.id) {
        const existingById = await db
          .select()
          .from(directoryListings)
          .where(eq(directoryListings.id, Number(item.id)));
        if (existingById.length > 0) {
          await db
            .update(directoryListings)
            .set(values)
            .where(eq(directoryListings.id, existingById[0].id));
          restoredListings++;
          continue;
        }
      }

      await db.insert(directoryListings).values(values);
      restoredListings++;
    }

    return NextResponse.json({
      ok: true,
      restored: {
        sections: restoredSections,
        towns: restoredTowns,
        listings: restoredListings,
      },
    });
  } catch (err) {
    console.error("Backup restore error:", err);
    return NextResponse.json(
      { error: "Failed to restore backup data." },
      { status: 500 },
    );
  }
}
