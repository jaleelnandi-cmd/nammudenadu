import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { handleApiError, ok } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { isVehicleCategory } from "@/lib/categories";
import { toDriverAdminDTO } from "@/lib/dto";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ error: "Feature removed." }, { status: 410 });
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => ({}));

    const name = String(body?.name ?? "").trim();
    const rawPhone = String(body?.mobile ?? body?.phone ?? "").trim();
    const digits = rawPhone.replace(/\D/g, "");
    const phone = digits.length >= 10 ? digits.slice(-10) : rawPhone;
    const rawCategory = String(body?.vehicleCategory ?? "auto").trim();
    const vehicleCategory = isVehicleCategory(rawCategory) ? rawCategory : "auto";
    const vehicleNumber = String(body?.vehicleNumber ?? "").trim().toUpperCase();
    const vehicleNotes = String(body?.vehicleNotes ?? "").trim();
    const rawTownId = body?.townId;

    if (!name || !phone || digits.length < 10) {
      return NextResponse.json(
        { error: "പേരും ശരിയായ 10 അക്ക ഫോൺ നമ്പറും നിർബന്ധമാണ്." },
        { status: 400 },
      );
    }

    const [existing] = await db
      .select({ id: drivers.id })
      .from(drivers)
      .where(eq(drivers.mobile, phone))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "ഈ മൊബൈൽ നമ്പറിൽ വാഹനം ഇതിനകം രജിസ്റ്റർ ചെയ്തിട്ടുണ്ട്." },
        { status: 409 },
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

    let town: { id: number; name: string; nameMl: string } | null = null;
    if (resolvedTownId) {
      const [foundTown] = await db
        .select({ id: towns.id, name: towns.name, nameMl: towns.nameMl })
        .from(towns)
        .where(eq(towns.id, resolvedTownId))
        .limit(1);
      town = foundTown ?? null;
    }

    const tempPassword = crypto.randomBytes(12).toString("hex");
    const [created] = await db
      .insert(drivers)
      .values({
        name,
        mobile: phone,
        passwordHash: await hashPassword(tempPassword),
        vehicleCategory,
        townId: town?.id ?? null,
        vehicleNumber: vehicleNumber || "N/A",
        vehicleNotes: vehicleNotes || null,
        isActive: false,
      })
      .returning();

    return ok(
      {
        ok: true,
        pendingApproval: true,
        id: created.id,
        driver: toDriverAdminDTO(created, town),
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
