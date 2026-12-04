import "server-only";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { db } from "@/db";
import { drivers, type Admin, type Driver } from "@/db/schema";
import { getScopedAdminSessionToken } from "@/lib/admin-request-context";
import {
  ADMIN_SESSION_COOKIE, ADMIN_SESSION_SECONDS,
  issueAdminSession, resolveAdminSession, revokeAdminSessions,
} from "@/lib/admin-sessions";

// Driver JWT behavior is unchanged. Admin sessions no longer depend on this key.
const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "village-transport-dev-secret-change-me-in-prod",
);
export const DRIVER_COOKIE = "vt_driver_session";
export const ADMIN_COOKIE = ADMIN_SESSION_COOKIE;
export const DRIVER_SESSION_MAX_AGE = 60 * 60 * 24 * 365;
export const ADMIN_SESSION_MAX_AGE = ADMIN_SESSION_SECONDS;
const LEGACY_ADMIN_COOKIES = ["vt_admin_session", "vt_admin_signed_out"];
type DriverTokenPayload = { role: "driver"; sub: string; sv: number };

export function hashPassword(password: string) { return bcrypt.hash(password, 10); }
export function verifyPassword(password: string, hash: string) { return bcrypt.compare(password, hash); }

export async function createDriverToken(driver: Pick<Driver, "id" | "sessionVersion">) {
  const now = Math.floor(Date.now() / 1000);
  const payload: DriverTokenPayload = { role: "driver", sub: String(driver.id), sv: driver.sessionVersion };
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now)
    .setExpirationTime(now + DRIVER_SESSION_MAX_AGE).sign(SECRET);
}

/** Admin tokens are random, revocable DB sessions, not process-key-dependent JWTs. */
export function createAdminToken(admin: Pick<Admin, "id" | "passwordHash">) {
  return issueAdminSession(admin);
}

/** Detect HTTPS at the public edge, including SSL-terminating reverse proxies. */
export function isSecureRequest(req: Request | null | undefined) {
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim().toLowerCase() === "https";
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  if (origin?.startsWith("https://")) return true;
  return new URL(req.url).protocol === "https:";
}

export function setSessionCookie(res: NextResponse, req: Request, name: string, token: string, maxAge: number) {
  const secure = isSecureRequest(req);
  res.cookies.set(name, token, {
    httpOnly: true, path: "/", maxAge, secure,
    sameSite: secure ? "none" : "lax",
    ...(secure ? { partitioned: true } : {}),
  });
}

/** Append deletion headers without overwriting another Set-Cookie variant. */
function expireCookie(res: NextResponse, name: string, path: string, secure: boolean) {
  const base = `${name}=; Path=${path}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly`;
  res.headers.append("Set-Cookie", `${base}; SameSite=Lax${secure ? "; Secure" : ""}`);
  if (secure) res.headers.append("Set-Cookie", `${base}; SameSite=None; Secure; Partitioned`);
}

export function clearSessionCookie(res: NextResponse, name: string, req?: Request) {
  expireCookie(res, name, "/", isSecureRequest(req));
}

/** Remove legacy artifacts only. They NEVER participate in v4 authorization. */
export function clearLegacyAdminCookies(res: NextResponse, req: Request) {
  for (const name of LEGACY_ADMIN_COOKIES) {
    for (const path of ["/", "/admin", "/api", "/api/admin"]) {
      expireCookie(res, name, path, isSecureRequest(req));
    }
  }
}

export function clearAdminSessionCookies(res: NextResponse, req: Request) {
  clearSessionCookie(res, ADMIN_COOKIE, req);
  clearLegacyAdminCookies(res, req);
}

/** A dedicated application header is supported when a proxy reserves Authorization. */
async function readHeaderTokens(): Promise<string[]> {
  const hdrs = await headers();
  const auth = hdrs.get("authorization");
  const appToken = hdrs.get("x-nattu-vandi-session")?.trim();
  const bearer = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  return [...new Set([appToken, bearer].filter((token): token is string => Boolean(token) && token!.length <= 4096))];
}

async function adminTokenCandidates() {
  // An RPC body credential is authoritative for this request. Never silently
  // fall back to another user's ambient cookie if that credential is invalid.
  const scoped = getScopedAdminSessionToken();
  if (scoped !== undefined) return [scoped];
  const store = await cookies();
  return [...await readHeaderTokens(), ...store.getAll(ADMIN_COOKIE).map((cookie) => cookie.value)];
}

/** Server-verified state, shared by the API guard, /me and the basic HTML console. */
export async function getAdminSession() {
  return resolveAdminSession(await adminTokenCandidates());
}

export type SafeAdmin = Pick<Admin, "id" | "username" | "createdAt">;
export async function getCurrentAdmin(): Promise<SafeAdmin | null> {
  return (await getAdminSession()).admin;
}

export async function revokeCurrentAdminSessions() {
  await revokeAdminSessions(await adminTokenCandidates());
}

export type SafeDriver = Omit<Driver, "passwordHash">;
export function toSafeDriver(driver: Driver): SafeDriver {
  const { passwordHash, ...safe } = driver;
  void passwordHash;
  return safe;
}

/** Driver credentials retain their existing JWT + sessionVersion validation. */
export async function getCurrentDriver(): Promise<SafeDriver | null> {
  const store = await cookies();
  const candidates = [...await readHeaderTokens(), ...store.getAll(DRIVER_COOKIE).map((cookie) => cookie.value)];
  for (const token of [...new Set(candidates)]) {
    let payload: DriverTokenPayload;
    try {
      const verified = await jwtVerify(token, SECRET, { algorithms: ["HS256"] });
      payload = verified.payload as unknown as DriverTokenPayload;
    } catch { continue; }
    if (payload.role !== "driver") continue;
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) continue;
    const [driver] = await db.select().from(drivers).where(eq(drivers.id, id)).limit(1);
    if (driver?.isActive && driver.sessionVersion === payload.sv) return toSafeDriver(driver);
  }
  return null;
}
