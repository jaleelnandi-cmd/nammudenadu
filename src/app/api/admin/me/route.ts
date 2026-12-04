import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { getAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
const responseHeaders = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie, Authorization, X-Nattu-Vandi-Session" };

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session.admin) return NextResponse.json({
      error: "Please sign in to the Admin Panel.", code: session.code,
    }, { status: 401, headers: responseHeaders });
    return NextResponse.json({
      admin: { id: session.admin.id, username: session.admin.username },
      session: { expiresAt: session.expiresAt.toISOString(), version: 4 },
    }, { headers: responseHeaders });
  } catch (err) { return handleApiError(err); }
}
