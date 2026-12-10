import { eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";
import { parseNoticesFromNotes } from "@/lib/scrolling-notice";

export const dynamic = "force-dynamic";

const NOTICE_HOLDER_PHONE = "0000000000";

export async function GET() {
  try {
    await ensureSeeded().catch(() => null);
    const rows = await db
      .select()
      .from(directoryListings)
      .where(eq(directoryListings.phone, NOTICE_HOLDER_PHONE))
      .limit(1);

    const notices = rows[0] ? parseNoticesFromNotes(rows[0].notes) : [];
    return ok({ notices });
  } catch (err) {
    return handleApiError(err);
  }
}