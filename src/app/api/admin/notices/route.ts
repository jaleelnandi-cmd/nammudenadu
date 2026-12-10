import { eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok, parseJson } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";
import {
  embedNoticesInNotes,
  parseNoticesFromNotes,
  type ScrollingNoticeItem,
} from "@/lib/scrolling-notice";
import { z } from "zod";

export const dynamic = "force-dynamic";

const NOTICE_HOLDER_PHONE = "0000000000";

const noticeItemSchema = z.object({
  id: z.string().min(1).max(80),
  messageMl: z.string().min(1).max(1000),
  scope: z.enum(["main", "folder"]),
  sectionSlug: z.string().max(120).optional().default(""),
  subFolderSlug: z.string().max(120).optional().default(""),
  scrollMode: z.enum(["once", "continuous"]),
  expiresAt: z.string().max(80).optional().default(""),
  active: z.boolean().default(true),
  textTone: z.enum(["blue", "black"]).optional().default("blue"),
  updatedAt: z.string().max(80).optional().default(""),
});

const saveNoticesSchema = z.object({
  notices: z.array(noticeItemSchema).max(50),
});

async function getOrCreateHolderRow() {
  const existing = await db
    .select()
    .from(directoryListings)
    .where(eq(directoryListings.phone, NOTICE_HOLDER_PHONE))
    .limit(1);

  if (existing[0]) return existing[0];

  const [firstTown] = await db.select().from(towns).limit(1);
  const [inserted] = await db
    .insert(directoryListings)
    .values({
      townId: firstTown?.id ?? null,
      category: "service",
      subCategory: "general",
      name: "System Scrolling Notices",
      phone: NOTICE_HOLDER_PHONE,
      address: "System Config",
      serviceType: "notice_config",
      notes: embedNoticesInNotes("", []),
      isGlobal: true,
      isActive: false,
    })
    .returning();

  return inserted;
}

export async function GET() {
  try {
    await ensureSeeded().catch(() => null);
    await requireAdmin();
    const row = await getOrCreateHolderRow();
    return ok({ notices: parseNoticesFromNotes(row.notes) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded().catch(() => null);
    await requireAdmin();
    const body = await parseJson(req, saveNoticesSchema);
    const holder = await getOrCreateHolderRow();

    const normalized: ScrollingNoticeItem[] = body.notices.map((n) => ({
      ...n,
      messageMl: n.messageMl.trim(),
      sectionSlug: n.sectionSlug.trim(),
      subFolderSlug: n.subFolderSlug.trim(),
      updatedAt: new Date().toISOString(),
    }));

    const nextNotes = embedNoticesInNotes(holder.notes, normalized);
    await db
      .update(directoryListings)
      .set({ notes: nextNotes, updatedAt: new Date() })
      .where(eq(directoryListings.id, holder.id));

    return ok({ notices: normalized });
  } catch (err) {
    return handleApiError(err);
  }
}