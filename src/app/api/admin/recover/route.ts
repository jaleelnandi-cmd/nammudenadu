import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { admins } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { ApiError, handleApiError, ok, parseJson } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { mobileSchema, passwordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    mobile: mobileSchema,
    newUsername: z
      .string()
      .trim()
      .min(3, "Admin ID must be at least 3 characters")
      .max(64)
      .regex(/^[A-Za-z0-9_.-]+$/, "Admin ID may only contain letters, numbers, . _ -")
      .optional(),
    newPassword: passwordSchema.optional(),
  })
  .refine((d) => d.newUsername || d.newPassword, {
    message: "Enter a new admin ID or a new password",
  });

/**
 * POST /api/admin/recover
 * Body: { mobile, newUsername?, newPassword? }
 *
 * The admin's recovery mobile number is kept secret on the server and is never
 * shown in the UI. Supplying it proves ownership, which allows the admin ID
 * and/or password to be reset. Attempts are rate limited per IP.
 */
export async function POST(req: Request) {
  try {
    if (!checkRateLimit(`recover:${clientKey(req)}`, 5, 15 * 60 * 1000)) {
      throw new ApiError(429, "Too many attempts. Please wait 15 minutes and try again.");
    }

    await ensureSeeded();
    const data = await parseJson(req, schema);

    const [admin] = await db
      .select({ id: admins.id })
      .from(admins)
      .where(eq(admins.recoveryMobile, data.mobile))
      .limit(1);

    // Generic message: do not reveal whether the number is configured.
    if (!admin) {
      throw new ApiError(401, "Recovery details do not match our records.");
    }

    const patch: Partial<typeof admins.$inferInsert> = {};

    if (data.newUsername) {
      const [taken] = await db
        .select({ id: admins.id })
        .from(admins)
        .where(
          and(
            sql`lower(${admins.username}) = ${data.newUsername.toLowerCase()}`,
            ne(admins.id, admin.id),
          ),
        )
        .limit(1);
      if (taken) throw new ApiError(409, "That admin ID is already taken.");
      patch.username = data.newUsername;
    }

    if (data.newPassword) {
      patch.passwordHash = await hashPassword(data.newPassword);
    }

    const [updated] = await db
      .update(admins)
      .set(patch)
      .where(eq(admins.id, admin.id))
      .returning({ username: admins.username });

    return ok({
      ok: true,
      message: "Admin access updated. Please log in with your details.",
      username: updated.username,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
