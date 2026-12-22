import BulletinsPageClient from "@/components/BulletinsPageClient";

export default async function BulletinsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const rawSection = typeof params?.section === "string" ? params.section : undefined;
  return <BulletinsPageClient initialSection={rawSection} items={[]} />;
}