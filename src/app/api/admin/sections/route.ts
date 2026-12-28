import { revalidatePath } from "next/cache";
import { asc, eq, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { directorySections } from "@/db/schema";
import { CATEGORIES } from "@/lib/categories";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";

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

const deleteSectionSchema = z.object({
  slug: z.string().trim().min(1).max(80),
});

function revalidateCmsRoutes(slug?: string) {
  try {
    revalidatePath("/");
    revalidatePath("/services");
    revalidatePath("/add-number");
    revalidatePath("/directory/[section]", "page");
  revalidatePath("/directory/vehicles");
  revalidatePath("/directory/nattu-vandi");
    if (slug) {
      revalidatePath(`/directory/${slug}`);
    }
  } catch {
    // Ignore revalidation errors outside request context
  }
}

function toSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "sec_" + Date.now().toString(36);
}


async function ensureDefaultVehicleSections() {
  const existing = await db
    .select({ slug: directorySections.slug })
    .from(directorySections)
    .where(eq(directorySections.parentSlug, "vehicles"));
  const have = new Set(existing.map((r) => r.slug.toLowerCase()));
  for (let i = 0; i < CATEGORIES.length; i++) {
    const c = CATEGORIES[i];
    const slug = String(c.slug) === "goods-vehicle" ? "goods" : c.slug;
    if (have.has(slug) || have.has(c.slug)) continue;
    await db.insert(directorySections).values({
      slug,
      title: c.name,
      titleMl: c.malayalam,
      parentSlug: "vehicles",
      emoji: "",
      isTownSpecific: false,
      sortOrder: i + 1,
      isActive: true,
    }).onConflictDoNothing();
  }
}

export async function GET() {
    await ensureDefaultVehicleSections();
  try {
    await requireAdmin();
    const rows = await db
      .select()
      .from(directorySections)
      .where(eq(directorySections.isActive, true))
      .orderBy(asc(directorySections.sortOrder), asc(directorySections.id));
    return ok({ sections: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req, createSectionSchema);
    const slug = toSlug(body.title);
    const titleMl =
      body.titleMl && body.titleMl.length > 0 ? body.titleMl : body.title;
    const emoji = body.emoji && body.emoji.length > 0 ? body.emoji : "";
    const parentSlug = body.parentSlug ?? null;
    const isTownSpecific =
      typeof body.isTownSpecific === "boolean"
        ? body.isTownSpecific
        : parentSlug === "shop";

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
      revalidateCmsRoutes(slug);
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

    revalidateCmsRoutes(slug);
    return ok({ section: created }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiError) return handleApiError(err);
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req, patchSectionSchema);
    const titleMl =
      body.titleMl && body.titleMl.length > 0 ? body.titleMl : body.title;
    const emoji = body.emoji && body.emoji.length > 0 ? body.emoji : "";
    const parentSlug = body.parentSlug !== undefined ? body.parentSlug : null;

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
          isActive: true,
          updatedAt: new Date(),
        })
        .where(eq(directorySections.slug, body.slug))
        .returning();
      revalidateCmsRoutes(body.slug);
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

    revalidateCmsRoutes(body.slug);
    return ok({ section: created });
  } catch (err) {
    return handleApiError(err);
  }
}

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

    await db
      .delete(directorySections)
      .where(eq(directorySections.parentSlug, slug));

    const deleted = await db
      .delete(directorySections)
      .where(
        or(
          eq(directorySections.slug, slug),
          eq(directorySections.slug, slug.replace(/-/g, "_")),
          eq(directorySections.slug, slug.replace(/_/g, "-")),
        ),
      )
      .returning();

    revalidateCmsRoutes(slug);
    return ok({ deleted: true, slug, removedCount: deleted.length });
  } catch (err) {
    return handleApiError(err);
  }
}