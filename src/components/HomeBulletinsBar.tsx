import Link from "next/link";
import { DEFAULT_BULLETIN_SECTIONS } from "@/lib/bulletins";

export function HomeBulletinsBar() {
  return (
    <section className="mx-2.5 my-2.5 rounded-2xl border border-teal-300/90 bg-gradient-to-b from-[#e9f8f6] to-[#d2f2ee] p-2.5 shadow-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2
          style={{ fontFamily: "var(--font-baloo-chettan), 'Noto Sans Malayalam', sans-serif" }}
          className="text-[15px] font-extrabold leading-tight text-[#0d4a47]"
        >
          അറിയിപ്പുകൾ &amp; ഒഴിവുകൾ
        </h2>
        <Link
          href="/bulletins"
          style={{ fontFamily: "var(--font-baloo-chettan), 'Noto Sans Malayalam', sans-serif" }}
          className="shrink-0 rounded-lg border border-teal-400/70 bg-white/85 px-2 py-0.5 text-[11px] font-extrabold text-[#0f5c57] transition hover:bg-teal-600 hover:text-white active:bg-teal-700 active:text-white"
        >
          എല്ലാം കാണുക
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {DEFAULT_BULLETIN_SECTIONS.map((sec) => (
          <Link
            key={sec.slug}
            href={`/bulletins#${sec.slug}`}
            className="group flex min-h-[58px] min-w-0 items-center justify-center rounded-xl border border-teal-300/90 bg-gradient-to-b from-[#f4fcfb] to-[#d6f3ee] px-2 py-2 text-center transition duration-150 hover:border-teal-500 hover:from-[#99e0d6] hover:to-[#5ec7b8] active:scale-[0.98] active:border-teal-700 active:from-[#0f766e] active:to-[#0d9488]"
          >
            <span
              style={{ fontFamily: "var(--font-baloo-chettan), 'Noto Sans Malayalam', sans-serif" }}
              className="line-clamp-2 break-words text-[11.5px] font-extrabold leading-[1.16] text-[#0d4a47] group-hover:text-[#062f2d] group-active:text-white"
            >
              {sec.titleMl}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
