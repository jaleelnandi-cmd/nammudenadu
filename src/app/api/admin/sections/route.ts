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
  parentSlug: z.string().trim().max(60).nullable().optional(),
  emoji: z.string().trim().max(12).optional(),
  isTownSpecific: z.boolean().optional(),
});

const patchSectionSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(80),
  titleMl: z.string().trim().max(80).optional(),
  parentSlug: z.string().trim().max(60).nullable().optional(),
  emoji: z.string().trim().max(12).optional(),
});

type StoredSection = {
  id: number;
  slug: string;
  title: string;
  titleMl: string;
  parentSlug: string | null;
  emoji: string;
  isTownSpecific: boolean;
  isActive: boolean;
};

const memSections: StoredSection[] = [];
const hiddenSlugs = new Set<string>();

function toSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "sec_" + Date.now().toString(36);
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
            sortOrder: 50,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
      return ok({ sections: merged, hiddenSlugs: Array.from(hiddenSlugs) });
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
    const parentSlug = body.parentSlug ?? null;
    const isTownSpecific =
      typeof body.isTownSpecific === "boolean"
        ? body.isTownSpecific
        : parentSlug === "shop";

    try {
      const [existing] = await db
        .select()
        .from(directorySections)
        .where(eq(directorySections.slug, slug))
        .limit(1);
      if (existing) {
        const [updated] = await db
          .update(directorySections)
          .set({
            title: body.title,
            titleMl,
            parentSlug,
            emoji,
            isTownSpecific,
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(directorySections.slug, slug))
          .returning();
        return ok({ section: updated }, { status: 200 });
      }
      const [created] = await db
        .insert(directorySections)
        .values({
          slug,
          title: body.title,
          titleMl,
          parentSlug,
          emoji,
          isTownSpecific,
          sortOrder: 50,
          isActive: true,
        })
        .returning();
      return ok({ section: created }, { status: 201 });
    } catch {
      const existingIdx = memSections.findIndex((m) => m.slug === slug);
      const item: StoredSection = {
        id: existingIdx >= 0 ? memSections[existingIdx].id : memSections.length + 1,
        slug,
        title: body.title,
        titleMl,
        parentSlug,
        emoji,
        isTownSpecific,
        isActive: true,
      };
      if (existingIdx >= 0) memSections[existingIdx] = item;
      else memSections.push(item);
      return ok({ section: item }, { status: 201 });
    }
  } catch (err) {
    if (err instanceof ApiError) return handleApiError(err);
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req, patchSectionSchema);
    const titleMl = body.titleMl && body.titleMl.length > 0 ? body.titleMl : body.title;
    const emoji = body.emoji && body.emoji.length > 0 ? body.emoji : "📌";
    const parentSlug = body.parentSlug !== undefined ? body.parentSlug : null;

    try {
      const [existing] = await db
        .select()
        .from(directorySections)
        .where(eq(directorySections.slug, body.slug))
        .limit(1);

      if (existing) {
        const [updated] = await db
          .update(directorySections)
          .set({
            title: body.title,
            titleMl,
            parentSlug,
            emoji,
            updatedAt: new Date(),
          })
          .where(eq(directorySections.slug, body.slug))
          .returning();
        return ok({ section: updated });
      }

      const [created] = await db
        .insert(directorySections)
        .values({
          slug: body.slug,
          title: body.title,
          titleMl,
          parentSlug,
          emoji,
          isTownSpecific: parentSlug === "shop",
          sortOrder: 50,
          isActive: true,
        })
        .returning();
      return ok({ section: created });
    } catch {
      const idx = memSections.findIndex((m) => m.slug === body.slug);
      const item: StoredSection = {
        id: idx >= 0 ? memSections[idx].id : memSections.length + 1,
        slug: body.slug,
        title: body.title,
        titleMl,
        parentSlug,
        emoji,
        isTownSpecific: parentSlug === "shop",
        isActive: true,
      };
      if (idx >= 0) memSections[idx] = item;
      else memSections.push(item);
      return ok({ section: item });
    }
  } catch (err) {
    return handleApiError(err);
  }
}

const deleteSectionSchema = z.object({
  slug: z.string().trim().min(1).max(80),
});

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const querySlug = url.searchParams.get("slug")?.trim();

    let slug = querySlug || "";
    if (!slug) {
      const body = await parseJson(req, deleteSectionSchema);
      slug = body.slug;
    }

    if (!slug) {
      throw new ApiError(400, "Section slug is required");
    }
    hiddenSlugs.add(slug);

    for (let i = memSections.length - 1; i >= 0; i--) {
      if (memSections[i].slug === slug || memSections[i].parentSlug === slug) {
        memSections.splice(i, 1);
      }
    }

    try {
      await db
        .delete(directorySections)
        .where(eq(directorySections.parentSlug, slug));

      const deleted = await db
        .delete(directorySections)
        .where(eq(directorySections.slug, slug))
        .returning();

      return ok({ deleted: true, slug, removedCount: deleted.length });
    } catch {
      return ok({ deleted: true, slug, fallback: true });
    }
  } catch (err) {
    return handleApiError(err);
  }
}