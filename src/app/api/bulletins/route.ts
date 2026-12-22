import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bulletinItems } from "@/db/bulletinSchema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const section = searchParams.get("section");
    const rows = section
      ? await db.select().from(bulletinItems).where(eq(bulletinItems.section, section)).orderBy(desc(bulletinItems.id))
      : await db.select().from(bulletinItems).orderBy(desc(bulletinItems.id));

    return NextResponse.json({
      ok: true,
      items: rows.map((r) => ({
        id: String(r.id),
        section: r.section,
        subSectionSlug: r.subSectionSlug ?? undefined,
        title: r.title,
        imageUrl: r.imageUrl ?? undefined,
        externalUrl: r.externalUrl ?? undefined,
        createdAt: r.createdAt.toISOString().slice(0, 10),
      })),
    });
  } catch (err) {
    console.error("GET /api/bulletins error:", err);
    return NextResponse.json({ ok: false, items: [], error: "DB read failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const section = typeof body?.section === "string" ? body.section.trim() : "";
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const subSectionSlug = typeof body?.subSectionSlug === "string" && body.subSectionSlug.trim() ? body.subSectionSlug.trim() : null;
    const imageUrl = typeof body?.imageUrl === "string" && body.imageUrl.trim() ? body.imageUrl.trim() : null;
    const externalUrl = typeof body?.externalUrl === "string" && body.externalUrl.trim() ? body.externalUrl.trim() : null;

    if (!section || !title) {
      return NextResponse.json({ ok: false, error: "section and title are required" }, { status: 400 });
    }

    const [created] = await db
      .insert(bulletinItems)
      .values({ section, subSectionSlug, title, imageUrl, externalUrl })
      .returning();

    return NextResponse.json({
      ok: true,
      item: {
        id: String(created.id),
        section: created.section,
        subSectionSlug: created.subSectionSlug ?? undefined,
        title: created.title,
        imageUrl: created.imageUrl ?? undefined,
        externalUrl: created.externalUrl ?? undefined,
        createdAt: created.createdAt.toISOString().slice(0, 10),
      },
    });
  } catch (err) {
    console.error("POST /api/bulletins error:", err);
    return NextResponse.json({ ok: false, error: "DB insert failed" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 });
    }
    await db.delete(bulletinItems).where(eq(bulletinItems.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/bulletins error:", err);
    return NextResponse.json({ ok: false, error: "DB delete failed" }, { status: 500 });
  }
}