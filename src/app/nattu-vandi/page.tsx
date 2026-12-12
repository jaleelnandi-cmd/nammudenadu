import type { Metadata } from "next";

import DirectorySectionPage, {
  generateMetadata as generateDirectoryMetadata,
} from "@/app/directory/[section]/page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return generateDirectoryMetadata({
    params: Promise.resolve({ section: "nattu-vandi" }),
  });
}

export default async function NattuVandiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return DirectorySectionPage({
    params: Promise.resolve({ section: "nattu-vandi" }),
    searchParams,
  });
}
