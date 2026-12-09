import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { requireAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

const g = globalThis as typeof globalThis & { __nvOpenAddEnabled?: boolean };
if (typeof g.__nvOpenAddEnabled !== "boolean") {
  g.__nvOpenAddEnabled = true;
}

async function readSplashEnabledFromDb(): Promise<boolean | null> {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS intro_splash_config (
        id integer PRIMARY KEY,
        payload text NOT NULL,
        updated_at timestamp DEFAULT now()
      )
    `);
    const res = await db.execute(
      sql`SELECT payload FROM intro_splash_config WHERE id = 1 LIMIT 1`,
    );
    const rows = Array.isArray((res as { rows?: unknown[] }).rows)
      ? (res as { rows: Array<{ payload?: string }> }).rows
      : Array.isArray(res)
        ? (res as Array<{ payload?: string }>)
        : [];
    const raw = rows[0]?.payload;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { enabled?: unknown };
    return typeof parsed?.enabled === "boolean" ? parsed.enabled : null;
  } catch {
    return null;
  }
}

async function writeSplashEnabledToDb(enabled: boolean): Promise<void> {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS intro_splash_config (
        id integer PRIMARY KEY,
        payload text NOT NULL,
        updated_at timestamp DEFAULT now()
      )
    `);
    const res = await db.execute(
      sql`SELECT payload FROM intro_splash_config WHERE id = 1 LIMIT 1`,
    );
    const rows = Array.isArray((res as { rows?: unknown[] }).rows)
      ? (res as { rows: Array<{ payload?: string }> }).rows
      : Array.isArray(res)
        ? (res as Array<{ payload?: string }>)
        : [];
    let current: Record<string, unknown> = {
      enabled,
      seconds: 2,
      title: "",
      message: "",
      mediaUrl: "",
      mediaType: "none",
    };
    if (rows[0]?.payload) {
      try {
        current = { ...current, ...(JSON.parse(rows[0].payload) as Record<string, unknown>) };
      } catch {
        // ignore parse error
      }
    }
    current.enabled = enabled;
    current.updatedAt = new Date().toISOString();
    const serialized = JSON.stringify(current);
    await db.execute(
      sql`
        INSERT INTO intro_splash_config (id, payload, updated_at)
        VALUES (1, ${serialized}, now())
        ON CONFLICT (id) DO UPDATE
        SET payload = EXCLUDED.payload, updated_at = now()
      `,
    );
  } catch {
    // fallback to memory flag
  }
}

export async function GET() {
  const dbEnabled = await readSplashEnabledFromDb();
  const enabled = typeof dbEnabled === "boolean" ? dbEnabled : g.__nvOpenAddEnabled !== false;
  g.__nvOpenAddEnabled = enabled;
  return NextResponse.json({ enabled }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const currentDb = await readSplashEnabledFromDb();
    const currentEnabled = typeof currentDb === "boolean" ? currentDb : g.__nvOpenAddEnabled !== false;

    const nextEnabled =
      typeof body?.enabled === "boolean" ? body.enabled : !currentEnabled;

    g.__nvOpenAddEnabled = nextEnabled;
    await writeSplashEnabledToDb(nextEnabled);

    return NextResponse.json({ enabled: nextEnabled }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}