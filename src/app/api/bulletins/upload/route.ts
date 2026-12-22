import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    name: file.name,
    size: file.size,
    type: file.type,
    note: "Connect Supabase Storage / Vercel Blob / Neon here for persistent public URLs.",
  });
}