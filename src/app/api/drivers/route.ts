import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ error: "Feature removed." }, { status: 410 });
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => ({}));

    const name = String(body?.name ?? "").trim();
    const phone = String(body?.mobile ?? body?.phone ?? "").trim();
    const vehicleCategory = String(body?.vehicleCategory ?? "auto").trim();
    const vehicleNumber = String(body?.vehicleNumber ?? "").trim();
    const vehicleNotes = String(body?.vehicleNotes ?? "").trim();
    const rawTownId = body?.townId;

    if (!name || !phone) {
      return NextResponse.json(
        { error: "പേരും ഫോൺ നമ്പറും നിർബന്ധമാണ്." },
        { status: 400 },
      );
    }

    let resolvedTownId: number | null =
      typeof rawTownId === "number" && Number.isFinite(rawTownId)
        ? rawTownId
        : rawTownId
          ? Number(rawTownId)
          : null;

    if (!resolvedTownId || Number.isNaN(resolvedTownId)) {
      const [firstTown] = await db
        .select()
        .from(towns)
        .where(eq(towns.isActive, true))
        .limit(1);
      resolvedTownId = firstTown?.id ?? null;
    }

    const noteParts = [
      vehicleCategory ? `[VEHICLE:${vehicleCategory}]` : "",
      vehicleNumber ? `[REG:${vehicleNumber}]` : "",
      vehicleNotes,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const [created] = await db
      .insert(directoryListings)
      .values({
        townId: resolvedTownId,
        isGlobal: false,
        category: "service",
        serviceType: "other",
        name,
        address: vehicleNumber || "Nandi Bazar",
        phone,
        notes: noteParts || null,
        isActive: false,
      })
      .returning();

    return ok(
      {
        ok: true,
        pendingApproval: true,
        id: created.id,
        listing: created,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH() {
  return NextResponse.json({ error: "Feature removed." }, { status: 410 });
}

export async function DELETE() {
  return NextResponse.json({ error: "Feature removed." }, { status: 410 });
}
