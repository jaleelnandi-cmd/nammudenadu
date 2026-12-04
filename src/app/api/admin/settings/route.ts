import { and, eq, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { adminSessions, admins } from "@/db/schema";
import { ApiError, handleApiError, parseJson } from "@/lib/api";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MAX_AGE,
  createAdminToken,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { requireAdmin } from "@/lib/guards";
import { updateAdminCredentialsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/settings
 * Allows the authenticated admin to persistently update their Admin User ID
 * (e.g. mobile number) and/or Password in PostgreSQL.
 * Revokes all prior admin sessions and issues a fresh session token so the
 * current browser stays signed in seamlessly.
 */
export async function POST(req: Request) {
  try {
    const currentAdmin = await requireAdmin();
    const data = await parseJson(req, updateAdminCredentialsSchema);

    const [adminRow] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, currentAdmin.id))
      .limit(1);

    if (!adminRow) {
      throw new ApiError(404, "Admin account not found.");
    }

    const validCurrent = await verifyPassword(
      data.currentPassword,
      adminRow.passwordHash,
    );
    if (!validCurrent) {
      throw new ApiError(401, "Current password is incorrect.");
    }

    const patch: Partial<typeof admins.$inferInsert> = {};

    if (data.newUsername) {
      const [taken] = await db
        .select({ id: admins.id })
        .from(admins)
        .where(
          and(
            sql`lower(${admins.username}) = ${data.newUsername.toLowerCase()}`,
            ne(admins.id, adminRow.id),
          ),
        )
        .limit(1);
      if (taken) {
        throw new ApiError(409, "That Admin User ID is already in use.");
      }
      patch.username = data.newUsername;
    }

    if (data.newPassword) {
      patch.passwordHash = await hashPassword(data.newPassword);
    }

    const updated = await db.transaction(async (tx) => {
      const [saved] = await tx
        .update(admins)
        .set(patch)
        .where(eq(admins.id, adminRow.id))
        .returning();

      // Revoke older sessions for this admin when credentials change
      await tx
        .update(adminSessions)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            eq(adminSessions.adminId, adminRow.id),
            sql`${adminSessions.revokedAt} is null`,
          ),
        );

      return saved;
    });

    const newToken = await createAdminToken(updated);

    const res = NextResponse.json(
      {
        ok: true,
        message: "Admin credentials updated and saved permanently.",
        admin: { id: updated.id, username: updated.username },
        token: newToken,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          Vary: "Cookie, Authorization, X-Nattu-Vandi-Session",
        },
      },
    );
    setSessionCookie(res, req, ADMIN_COOKIE, newToken, ADMIN_SESSION_MAX_AGE);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
