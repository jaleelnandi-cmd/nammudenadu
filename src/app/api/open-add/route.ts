import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

const g = globalThis as typeof globalThis & { __nvOpenAddEnabled?: boolean };
if (typeof g.__nvOpenAddEnabled !== "boolean") {
  g.__nvOpenAddEnabled = true;
}

export async function GET() {
  return NextResponse.json({ enabled: g.__nvOpenAddEnabled !== false });
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    if (typeof body?.enabled === "boolean") {
      g.__nvOpenAddEnabled = body.enabled;
    } else {
      g.__nvOpenAddEnabled = !(g.__nvOpenAddEnabled !== false);
    }
    return NextResponse.json({ enabled: g.__nvOpenAddEnabled });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
