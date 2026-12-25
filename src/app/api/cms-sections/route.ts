import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { directorySections } from "@/db/schema";
import { getUnifiedCmsData } from "@/lib/unified-cms";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const section = (req.nextUrl.searchParams.get("section") || "").trim();
    const townRaw = req.nextUrl.searchParams.get("townId");
    const townId = townRaw && /^\d+$/.test(townRaw) ? Number(townRaw) : null;

    const rows = await db
      .select()
      .from(directorySections)
      .where(eq(directorySections.isActive, true))
      .orderBy(asc(directorySections.sortOrder), asc(directorySections.id));

    const mainSections = rows
      .filter((r) => !r.parentSlug || !String(r.parentSlug).trim())
      .map((r) => ({
        slug: r.slug,
        title: r.title,
        titleMl: r.titleMl || r.title,
        emoji: r.emoji || "",
        isTownSpecific: Boolean(r.isTownSpecific),
        href: r.slug === "service" ? "/services" : `/directory/${r.slug}`,
        addHref: `/add-number?section=${encodeURIComponent(r.slug)}`,
      }));

    if (!section) {
      return NextResponse.json({
        ok: true,
        mainSections,
        subSections: [],
      });
    }

    const cms = await getUnifiedCmsData(section, townId);
    const parentSet = new Set([
      section.toLowerCase(),
      cms.mainSection.slug.toLowerCase(),
      ...(section.toLowerCase() === "vehicles" || cms.mainSection.slug === "vehicles"
        ? ["vehicle", "vehicles", "nattu-vandi", "nattu_vandi"]
        : []),
    ]);

    const dbSubs = rows
      .filter((r) => r.parentSlug && parentSet.has(String(r.parentSlug).trim().toLowerCase()))
      .map((r) => ({
        slug: r.slug,
        parentSlug: String(r.parentSlug).trim(),
        title: r.title,
        titleMl: r.titleMl || r.title,
        emoji: r.emoji || "",
        badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
        addHref: `/add-number?section=${encodeURIComponent(cms.mainSection.slug)}&sub=${encodeURIComponent(r.slug)}`,
      }));

    const seen = new Set<string>();
    const subSections = [...dbSubs, ...cms.subSections.map((s) => ({
      ...s,
      addHref: `/add-number?section=${encodeURIComponent(cms.mainSection.slug)}&sub=${encodeURIComponent(s.slug)}`,
    }))].filter((s) => {
      const key = `${s.slug.toLowerCase()}|${(s.titleMl || s.title).trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return NextResponse.json({
      ok: true,
      section: cms.mainSection.slug,
      mainSections,
      subSections,
    });
  } catch (err) {
    console.error("GET /api/cms-sections failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to load CMS sections", mainSections: [], subSections: [] },
      { status: 500 }
    );
  }
}
