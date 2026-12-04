import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { admins, adminSessions, type Admin } from "@/db/schema";

export const ADMIN_SESSION_COOKIE = "nv_admin_session_v4";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 24 * 7;
const PREFIX = "nv4_";
const TOKEN_PATTERN = /^nv4_[A-Za-z0-9_-]{43}$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export type AdminIdentity = Pick<Admin, "id" | "username" | "createdAt">;
export type AdminSessionCode =
  | "ADMIN_SESSION_MISSING"
  | "ADMIN_SESSION_INVALID"
  | "ADMIN_SESSION_EXPIRED"
  | "ADMIN_SESSION_REVOKED"
  | "ADMIN_CREDENTIALS_CHANGED";
export type AdminSessionResult =
  | { admin: AdminIdentity; expiresAt: Date; code: null }
  | { admin: null; expiresAt: null; code: AdminSessionCode };

/** Generate a new independent 256-bit session after credentials were verified. */
export async function issueAdminSession(admin: Pick<Admin, "id" | "passwordHash">): Promise<string> {
  const token = PREFIX + randomBytes(32).toString("base64url");
  await db.insert(adminSessions).values({
    tokenHash: digest(token),
    adminId: admin.id,
    credentialFingerprint: digest(admin.passwordHash),
    // Issuance and expiry checks use PostgreSQL time, not a browser clock or
    // a process-local signing key that can differ after redeployments.
    expiresAt: sql`now() + interval '7 days'`,
  });
  return token;
}

/** Try the explicit header and every matching cookie; an old cookie never vetoes a valid session. */
export async function resolveAdminSession(tokens: string[]): Promise<AdminSessionResult> {
  const candidates = [...new Set(tokens)].filter((token) => TOKEN_PATTERN.test(token)).slice(0, 12);
  if (!candidates.length) {
    return { admin: null, expiresAt: null, code: tokens.length ? "ADMIN_SESSION_INVALID" : "ADMIN_SESSION_MISSING" };
  }
  const hashes = candidates.map(digest);
  const rows = await db.select({
    hash: adminSessions.tokenHash,
    id: admins.id,
    username: admins.username,
    createdAt: admins.createdAt,
    passwordHash: admins.passwordHash,
    fingerprint: adminSessions.credentialFingerprint,
    expiresAt: adminSessions.expiresAt,
    revokedAt: adminSessions.revokedAt,
    expired: sql<boolean>`${adminSessions.expiresAt} <= now()`,
  }).from(adminSessions)
    .innerJoin(admins, eq(adminSessions.adminId, admins.id))
    .where(inArray(adminSessions.tokenHash, hashes));

  let code: AdminSessionCode = "ADMIN_SESSION_INVALID";
  for (const hash of hashes) {
    const row = rows.find((candidate) => candidate.hash === hash);
    if (!row) continue;
    if (row.revokedAt) { code = "ADMIN_SESSION_REVOKED"; continue; }
    if (row.expired) { code = "ADMIN_SESSION_EXPIRED"; continue; }
    if (row.fingerprint !== digest(row.passwordHash)) { code = "ADMIN_CREDENTIALS_CHANGED"; continue; }
    return {
      admin: { id: row.id, username: row.username, createdAt: row.createdAt },
      expiresAt: row.expiresAt,
      code: null,
    };
  }
  return { admin: null, expiresAt: null, code };
}

/** Revoke only credentials presented by this browser, never future/other-device logins. */
export async function revokeAdminSessions(tokens: string[]) {
  const hashes = [...new Set(tokens)].filter((token) => TOKEN_PATTERN.test(token)).slice(0, 12).map(digest);
  if (!hashes.length) return;
  await db.update(adminSessions).set({ revokedAt: sql`now()` }).where(and(
    inArray(adminSessions.tokenHash, hashes), isNull(adminSessions.revokedAt),
  ));
}
