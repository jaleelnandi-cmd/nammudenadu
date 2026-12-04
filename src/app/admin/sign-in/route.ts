import { NextResponse } from "next/server";
import { authenticateAdmin, requireSameOriginForm } from "@/lib/admin-access";
import { ApiError } from "@/lib/api";
import {
  ADMIN_COOKIE, ADMIN_SESSION_MAX_AGE,
  clearLegacyAdminCookies, createAdminToken, setSessionCookie,
} from "@/lib/auth";
import { adminLoginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Plain HTML login uses exactly the same persistent session model as JSON login. */
export async function POST(req: Request) {
  try {
    requireSameOriginForm(req);
    if (Number(req.headers.get("content-length") ?? 0) > 8192) throw new ApiError(400, "Form too large");
    const form = await req.formData();
    const input = adminLoginSchema.safeParse({ username: form.get("username"), password: form.get("password") });
    if (!input.success) throw new ApiError(400, "Enter your username and password.");
    const admin = await authenticateAdmin(input.data.username, input.data.password);
    const token = await createAdminToken(admin);
    const res = new NextResponse(null, { status: 303, headers: {
      Location: "/admin/basic?signedin=1", "Cache-Control": "private, no-store",
    } });
    setSessionCookie(res, req, ADMIN_COOKIE, token, ADMIN_SESSION_MAX_AGE);
    clearLegacyAdminCookies(res, req);
    return res;
  } catch (err) {
    const code = err instanceof ApiError ? err.status === 401 ? "credentials" : err.status === 403 ? "origin" : "fields" : "unavailable";
    if (!(err instanceof ApiError)) console.error("[admin] Basic sign-in failed", err);
    return new NextResponse(null, { status: 303, headers: {
      Location: `/admin/basic?error=${code}`, "Cache-Control": "private, no-store",
    } });
  }
}
