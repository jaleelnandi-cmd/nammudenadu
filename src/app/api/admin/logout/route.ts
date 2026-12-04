import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { clearAdminSessionCookies, revokeCurrentAdminSessions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await revokeCurrentAdminSessions();
    const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
    clearAdminSessionCookies(res, req);
    return res;
  } catch (err) { return handleApiError(err); }
}
