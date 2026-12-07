import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { directorySections } from "@/db/schema";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSectionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  titleMl: z.string().trim().max(80).optional(),
  parentSlug: z.string().trim().min(1).max(60).default("shop"),
  emoji: z.string().trim().max(12).optional(),
});

const memSections: Array<{
  id: number;
  slug: string;
  title: string;
  titleMl: string;
  parentSlug: string;
  emoji: string;
  isActive: boolean;
}> = [];

function toSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "sub_" + Date.now().toString(36);
}

export async function GET() {
  try {
    await requireAdmin();
    try {
      const rows = await db
        .select()
        .from(directorySections)
        .orderBy(asc(directorySections.sortOrder), asc(directorySections.id));
      const merged = [...rows];
      for (const m of memSections) {
        if (!merged.some((r) => r.slug === m.slug)) {
          merged.push({
            ...m,
            isTownSpecific: m.parentSlug === "shop",
            sortOrder: 99,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
      return ok({ sections: merged });
    } catch {
      return ok({ sections: memSections });
    }
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req, createSectionSchema);
    const slug = toSlug(body.title);
    const titleMl = body.titleMl && body.titleMl.length > 0 ? body.titleMl : body.title;
    const emoji = body.emoji && body.emoji.length > 0 ? body.emoji : "📌";
    const isTownSpecific = body.parentSlug === "shop";

    try {
      const [existing] = await db
        .select()
        .from(directorySections)
        .where(eq(directorySections.slug, slug))
        .limit(1);
      if (existing) {
        return ok({ section: existing }, { status: 200 });
      }
      const [created] = await db
        .insert(directorySections)
        .values({
          slug,
          title: body.title,
          titleMl,
          parentSlug: body.parentSlug,
          emoji,
          isTownSpecific,
          sortOrder: 50,
          isActive: true,
        })
        .returning();
      return ok({ section: created }, { status: 201 });
    } catch {
      const item = {
        id: memSections.length + 1,
        slug,
        title: body.title,
        titleMl,
        parentSlug: body.parentSlug,
        emoji,
        isActive: true,
      };
      memSections.push(item);
      return ok({ section: item }, { status: 201 });
    }
  } catch (err) {
    if (err instanceof ApiError) return handleApiError(err);
    return handleApiError(err);
  }
}
