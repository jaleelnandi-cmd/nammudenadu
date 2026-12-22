import type { ReactNode } from "react";

export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return <>      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <a href="/admin" className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold text-slate-800">Admin Panel</a>
          <a href="/admin/bulletins" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Bulletins (അറിയിപ്പുകൾ)</a>
          <a href="/bulletins" target="_blank" rel="noopener noreferrer" className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">View Bulletins</a>
        </div>
      </div>
      {children}</>;
}
