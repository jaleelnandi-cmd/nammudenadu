import type { Metadata } from "next";
import Link from "next/link";

import { AppShell, buttonClass } from "@/components/ui";
import { ABOUT } from "@/lib/contact";
import { APP_NAME, APP_NAME_EN } from "@/lib/config";

export const metadata: Metadata = { title: "About" };

const SECTIONS = [
  { emoji: "ðŸ›º", name: "à´¨à´¾à´Ÿàµà´Ÿàµà´µà´£àµà´Ÿà´¿ (Nattu Vandi)" },
  { emoji: "ðŸ›ï¸", name: "Govt Offices" },
  { emoji: "ðŸ«", name: "Schools" },
  { emoji: "ðŸ¥", name: "Hospitals" },
  { emoji: "ðŸª", name: "Shops & Hotels" },
];

export default function AboutPage() {
  return (
    <AppShell title="About" subtitle={`${APP_NAME} Â· ${APP_NAME_EN}`} back="/">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-600 p-5 text-slate-900 shadow-md">
        <h2 className="text-2xl font-extrabold">{APP_NAME}</h2>
        <p className="mt-1 text-sm text-emerald-50">
          {APP_NAME_EN} Â· Local directory &amp; transport hub
        </p>
      </div>

      <section className="mt-5">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
          à´®à´²à´¯à´¾à´³à´‚
        </h3>
        <p className="leading-relaxed text-slate-800" lang="ml">
          {ABOUT.ml}
        </p>
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
          English
        </h3>
        <p className="leading-relaxed text-slate-800" lang="en">
          {ABOUT.en}
        </p>
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
          Community Hubs
        </h3>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SECTIONS.map((v) => (
            <li
              key={v.name}
              className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200"
            >
              <span aria-hidden="true" className="text-xl">
                {v.emoji}
              </span>
              {v.name}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-8 flex flex-col gap-2">
        <Link href="/" className={buttonClass("primary", "lg")}>
          Explore {APP_NAME}
        </Link>
        <Link href="/nattu-vandi" className={buttonClass("outline", "md")}>
          Open à´¨à´¾à´Ÿàµà´Ÿàµà´µà´£àµà´Ÿà´¿ (Vehicle Booking)
        </Link>
        <Link href="/contact" className={buttonClass("ghost", "md")}>
          Contact us
        </Link>
      </div>
    </AppShell>
  );
}

