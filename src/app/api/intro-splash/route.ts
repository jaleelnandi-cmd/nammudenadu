import { NextResponse } from "next/server";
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

let currentConfig: SplashConfig = {
  enabled: false,
  seconds: 5,
  title: "",
  message: "",
  mediaUrl: "",
  mediaType: "none",
  updatedAt: new Date().toISOString(),
};

export async function GET() {
  return NextResponse.json(
    { config: currentConfig },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const secs = Number(body.seconds);
    currentConfig = {
      enabled: Boolean(body.enabled),
      seconds: secs === 10 ? 10 : 5,
      title: String(body.title ?? "").trim().slice(0, 120),
      message: String(body.message ?? "").trim().slice(0, 400),
      mediaUrl: String(body.mediaUrl ?? "").trim().slice(0, 500),
      mediaType:
        body.mediaType === "video" || body.mediaType === "image" ? body.mediaType : "none",
      updatedAt: new Date().toISOString(),
    };
    return ok({ config: currentConfig });
  } catch (err) {
    return handleApiError(err);
  }
}
