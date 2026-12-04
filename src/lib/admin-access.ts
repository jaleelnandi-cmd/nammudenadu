import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { ApiError } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { normalizeMobile } from "@/lib/validation";

/**
 * Used by both JSON and ordinary HTML-form login. Authenticate against the
 * existing account; never reset an existing password or run unrelated schema
 * DDL/review migrations on the login request.
 */
export async function authenticateAdmin(username: string, password: string) {
  const find = () => db.select().from(admins)
    .where(sql`lower(${admins.username}) = ${username.trim().toLowerCase()}`).limit(1);
  let [admin] = await find();
  if (!admin) {
    const [anyAdmin] = await db.select({ id: admins.id }).from(admins).limit(1);
    // Bootstrap only an empty, already-migrated table using server configuration.
    const configuredName = process.env.ADMIN_USERNAME?.trim();
    const configuredPassword = process.env.ADMIN_PASSWORD;
    if (!anyAdmin && configuredName && configuredPassword) {
      await db.insert(admins).values({
        username: configuredName,
        passwordHash: await hashPassword(configuredPassword),
        recoveryMobile: normalizeMobile(process.env.ADMIN_RECOVERY_MOBILE ?? ""),
      }).onConflictDoNothing();
      [admin] = await find();
    }
  }
  if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
    throw new ApiError(401, "Incorrect admin username or password.", "ADMIN_CREDENTIALS_INVALID");
  }
  return admin;
}

/** Protect ordinary browser form POSTs against cross-site submissions. */
export function requireSameOriginForm(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "Open the login form from this app and try again.");
  }
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") throw new ApiError(403, "Please open this page directly in your browser.");
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const allowedHosts = [
      new URL(req.url).host,
      req.headers.get("host"),
      req.headers.get("x-forwarded-host")?.split(",")[0].trim(),
    ].filter(Boolean).map((host) => host!.toLowerCase());
    if (!allowedHosts.includes(originHost)) throw new Error("Origin mismatch");
  } catch {
    throw new ApiError(403, "Open the login form from this app and try again.");
  }
}
