import { NextResponse } from "next/server";

import { DRIVER_COOKIE, clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** POST /api/driver/logout – explicit logout clears the persistent session. */
export async function POST(req: Request) {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, DRIVER_COOKIE, req);
  return res;
}
