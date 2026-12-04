import { NextResponse } from "next/server";
import { authenticateAdmin } from "@/lib/admin-access";
import { handleApiError, parseJson } from "@/lib/api";
import {
  ADMIN_COOKIE, ADMIN_SESSION_MAX_AGE,
  clearLegacyAdminCookies, createAdminToken, setSessionCookie,
} from "@/lib/auth";
import { adminLoginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { username, password } = await parseJson(req, adminLoginSchema);
    const admin = await authenticateAdmin(username, password);
    // Persist the session before returning success to the browser.
    const token = await createAdminToken(admin);
    const res = NextResponse.json({ admin: { id: admin.id, username: admin.username }, token, sessionVersion: 4 }, {
      headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie, Authorization, X-Nattu-Vandi-Session" },
    });
    setSessionCookie(res, req, ADMIN_COOKIE, token, ADMIN_SESSION_MAX_AGE);
    clearLegacyAdminCookies(res, req);
    return res;
  } catch (err) { return handleApiError(err); }
}
