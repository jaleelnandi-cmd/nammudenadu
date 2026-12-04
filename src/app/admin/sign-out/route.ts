import { NextResponse } from "next/server";
import { requireSameOriginForm } from "@/lib/admin-access";
import { ApiError } from "@/lib/api";
import { clearAdminSessionCookies, revokeCurrentAdminSessions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    requireSameOriginForm(req);
    await revokeCurrentAdminSessions();
    const res = new NextResponse(null, { status: 303, headers: {
      Location: "/admin/basic?signedout=1", "Cache-Control": "private, no-store",
    } });
    clearAdminSessionCookies(res, req);
    return res;
  } catch (err) {
    return new Response(err instanceof ApiError ? "Use the sign-out form inside this app." : "Unable to sign out right now. Please retry.", {
      status: err instanceof ApiError ? err.status : 503,
    });
  }
}
