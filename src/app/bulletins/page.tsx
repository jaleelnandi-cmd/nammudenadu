import { desc } from "drizzle-orm";
import BulletinsPageClient from "@/components/BulletinsPageClient";
import { db } from "@/db";
import { bulletinItems } from "@/db/bulletinSchema";
import type { BulletinItem } from "@/lib/bulletins";

export const dynamic = "force-dynamic";

export default async function BulletinsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const rawSection = typeof params?.section === "string" ? params.section : undefined;

  const rows = await db
    .select()
    .from(bulletinItems)
    .orderBy(desc(bulletinItems.id))
    .catch((err) => {
      console.error("BulletinsPage DB error:", err);
      return [];
    });

  const items: BulletinItem[] = rows.map((r) => ({
    id: String(r.id),
    section: r.section as BulletinItem["section"],
    subSectionSlug: r.subSectionSlug ?? undefined,
    title: r.title,
    imageUrl: r.imageUrl ?? undefined,
    externalUrl: r.externalUrl ?? undefined,
    createdAt: r.createdAt.toISOString().slice(0, 10),
  }));

  return <BulletinsPageClient initialSection={rawSection} items={items} />;
}