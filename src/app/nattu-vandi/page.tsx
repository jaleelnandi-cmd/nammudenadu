import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function NattuVandiRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const town = typeof query.town === "string" && query.town.trim()
    ? `?town=${encodeURIComponent(query.town.trim())}`
    : "";
  redirect(`/directory/vehicles${town}`);
}
