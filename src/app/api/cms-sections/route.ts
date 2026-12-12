import { NextRequest, NextResponse } from "next/server";
import { getUnifiedCmsData } from "@/lib/unified-cms";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const section = (req.nextUrl.searchParams.get("section") || "").trim();
    const townRaw = req.nextUrl.searchParams.get("townId");
    const townId = townRaw && /^\d+$/.test(townRaw) ? Number(townRaw) : null;

    if (!section) {
      return NextResponse.json({ ok: true, subSections: [] });
    }

    const cms = await getUnifiedCmsData(section, townId);
    return NextResponse.json({
      ok: true,
      section: cms.mainSection.slug,
      subSections: cms.subSections.map((s) => ({
        slug: s.slug,
        parentSlug: s.parentSlug,
        title: s.title,
        titleMl: s.titleMl,
        emoji: s.emoji,
        badgeClass: s.badgeClass,
      })),
    });
  } catch (err) {
    console.error("GET /api/cms-sections failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to load CMS sub-sections", subSections: [] },
      { status: 500 }
    );
  }
}
