import Link from "next/link";

import { APP_NAME } from "@/lib/config";

/** Bottom-of-app footer with About / Contact links (shown on every screen). */
export function SiteFooter({ showAdmin = false }: { showAdmin?: boolean }) {
  return (
    <footer className="border-t border-slate-100 bg-slate-50 px-4 py-5 text-center">
      <nav className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 text-sm font-semibold">
        <Link href="/about" className="text-emerald-700 hover:underline">
          About
        </Link>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <Link href="/contact" className="text-emerald-700 hover:underline">
          Contact
        </Link>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <Link href="/download" className="text-emerald-700 hover:underline">
          Get the app
        </Link>
        {showAdmin ? (
          <>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <Link href="/admin" className="text-slate-500 hover:underline">
              Admin
            </Link>
          </>
        ) : null}
      </nav>
      <p className="mt-2 text-xs text-slate-400">
        © {new Date().getFullYear()} {APP_NAME}
      </p>
    </footer>
  );
}
