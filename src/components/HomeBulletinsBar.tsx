import Link from "next/link";
import { DEFAULT_BULLETIN_SECTIONS } from "@/lib/bulletins";

export function HomeBulletinsBar() {
  return (
    <section className="mx-auto my-6 max-w-5xl rounded-2xl border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900">അറിയിപ്പുകൾ &amp; ഒഴിവുകൾ</h2>
          <p className="text-xs text-slate-500">Notice Board · Education News · Job Vacancy (View Only)</p>
        </div>
        <Link
          href="/bulletins"
          className="shrink-0 text-xs font-semibold text-emerald-700 underline"
        >
          എല്ലാം കാണുക
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {DEFAULT_BULLETIN_SECTIONS.map((sec) => (
          <Link
            key={sec.slug}
            href={`/bulletins#${sec.slug}`}
            className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 transition hover:border-emerald-600 hover:bg-emerald-50/40"
          >
            <div className="break-words text-sm font-bold leading-snug text-slate-900">
              {sec.titleMl}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">{sec.subtitleEn}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}