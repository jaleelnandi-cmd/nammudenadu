import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { requireAdmin } from "@/lib/guards";
import { handleApiError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type SplashConfig = {
  enabled: boolean;
  seconds: number;
  title: string;
  message: string;
  mediaUrl: string;
  mediaType: "none" | "image" | "video";
  updatedAt: string;
};

let memorySplash: SplashConfig = {
  enabled: false,
  seconds: 5,
  title: "",
  message: "",
  mediaUrl: "",
  mediaType: "none",
  updatedAt: new Date().toISOString(),
};

function clampSeconds(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 5;
  return Math.min(Math.max(Math.round(n), 1), 60);
}

function normalizeConfig(parsed: Partial<SplashConfig> | null | undefined): SplashConfig {
  return {
    enabled: Boolean(parsed?.enabled),
    seconds: clampSeconds(parsed?.seconds),
    title: String(parsed?.title ?? ""),
    message: String(parsed?.message ?? ""),
    mediaUrl: String(parsed?.mediaUrl ?? ""),
    mediaType:
      parsed?.mediaType === "video" || parsed?.mediaType === "image"
        ? parsed.mediaType
        : "none",
    updatedAt: String(parsed?.updatedAt ?? new Date().toISOString()),
  };
}

async function ensureTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS intro_splash_config (
      id integer PRIMARY KEY,
      payload text NOT NULL,
      updated_at timestamp DEFAULT now()
    )
  `);
}

async function readFromDb(): Promise<SplashConfig | null> {
  try {
    await ensureTable();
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
    return normalizeConfig(JSON.parse(raw) as Partial<SplashConfig>);
  } catch {
    return null;
  }
}

export async function GET() {
  const dbCfg = await readFromDb();
  const cfg = dbCfg ?? memorySplash;
  return NextResponse.json(
    { config: cfg },
    { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const nextCfg = normalizeConfig({
      enabled: Boolean(body.enabled),
      seconds: clampSeconds(body.seconds),
      title: String(body.title ?? "").trim().slice(0, 140),
      message: String(body.message ?? "").trim().slice(0, 500),
      mediaUrl: String(body.mediaUrl ?? "").trim(),
      mediaType:
        body.mediaType === "video" || body.mediaType === "image"
          ? body.mediaType
          : "none",
      updatedAt: new Date().toISOString(),
    });

    memorySplash = nextCfg;

    try {
      await ensureTable();
      const serialized = JSON.stringify(nextCfg);
      await db.execute(
        sql`
          INSERT INTO intro_splash_config (id, payload, updated_at)
          VALUES (1, ${serialized}, now())
          ON CONFLICT (id) DO UPDATE
          SET payload = EXCLUDED.payload, updated_at = now()
        `,
      );
    } catch {
      // Keep memorySplash fallback
    }

    return ok({ config: nextCfg });
  } catch (err) {
    return handleApiError(err);
  }
}
