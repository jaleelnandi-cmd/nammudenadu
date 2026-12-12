import Link from "next/link";

const SUB_MENUS = [
  { slug: "auto", title: "ഓട്ടോ", subtitle: "Auto Rickshaw" },
  { slug: "car", title: "കാർ", subtitle: "Car / Taxi" },
  { slug: "goods-vehicle", title: "ഗുഡ്സ് വെഹിക്കിൾ", subtitle: "Goods Vehicle" },
  { slug: "bus", title: "ബസ്", subtitle: "Bus" },
  { slug: "traveller", title: "ട്രാവലർ / വാൻ", subtitle: "Traveller & Van" },
];

export default async function NattuVandiPage({
  searchParams,
}: {
  searchParams: Promise<{ town?: string }>;
}) {
  const params = await searchParams;
  const town = params?.town?.trim() || "";
  const townQuery = town ? `?town=${encodeURIComponent(town)}` : "";
  const addHref = town
    ? `/add-number?type=vehicle&town=${encodeURIComponent(town)}`
    : `/add-number?type=vehicle`;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">നാട്ടുവണ്ടി · Nattu Vandi</h1>
          <p className="text-sm text-gray-600">
            {town
              ? `ടൗൺ: ${town} (എല്ലാ ടൗണും കാണാൻ All Towns തിരഞ്ഞെടുക്കുക)`
              : "എല്ലാ ടൗണുകളിലെയും വാഹനങ്ങൾ"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/nattu-vandi"
            className="rounded-lg border px-3 py-2 text-sm font-medium"
          >
            All Towns
          </Link>
          <Link
            href={addHref}
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white"
          >
            + നമ്പർ ആഡ് ചെയ്യുക
          </Link>
          <Link
            href={`/${townQuery}`}
            className="rounded-lg border px-3 py-2 text-sm font-medium"
          >
            ഹോം പേജ്
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
        {SUB_MENUS.map((item) => {
          const href = town
            ? `/category/${encodeURIComponent(item.slug)}?town=${encodeURIComponent(town)}`
            : `/category/${encodeURIComponent(item.slug)}`;

          return (
            <Link
              key={item.slug}
              href={href}
              className="rounded-xl border p-4 shadow-sm transition hover:shadow"
            >
              <div className="text-lg font-bold">{item.title}</div>
              <div className="text-sm text-gray-500">{item.subtitle}</div>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
