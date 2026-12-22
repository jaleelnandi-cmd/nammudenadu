import PublicBulletinsView from "@/components/PublicBulletinsView";
import { DEFAULT_BULLETIN_SECTIONS } from "@/lib/bulletins";

export default function BulletinsPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-8 p-4">
      {DEFAULT_BULLETIN_SECTIONS.map((sec) => (
        <PublicBulletinsView key={sec.slug} section={sec} items={[]} />
      ))}
    </main>
  );
}