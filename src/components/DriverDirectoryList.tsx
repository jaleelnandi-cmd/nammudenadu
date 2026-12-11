"use client";

import { MobileText, buttonClass } from "@/components/ui";
import type { CategoryMeta } from "@/lib/categories";
import type { DriverContact } from "@/lib/types";
import { telHref } from "@/lib/utils";

export function DriverDirectoryList({
  category,
  initialDrivers,
}: {
  category: CategoryMeta;
  initialDrivers: DriverContact[];
}) {
  return (
    <ul className="space-y-2.5">
      {initialDrivers.map((d, idx) => {
        const firstName = d.name.split(" ")[0];
        const alternating =
          idx % 2 === 0
            ? "border-slate-200 bg-white"
            : "border-blue-200 bg-[#EFF6FF]";
        return (
          <li
            key={d.id}
            className={`rounded-2xl border p-4 shadow-sm ${alternating}`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${category.gradient} text-lg font-extrabold text-white`}
                aria-hidden="true"
              >
                {d.name.trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-slate-900">
                  {d.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-block rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-slate-900">
                    {d.vehicleNumber}
                  </span>
                  {d.townName ? (
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                      📌 {d.townName}
                    </span>
                  ) : null}
                </div>
                {d.vehicleNotes ? (
                  <p className="mt-1.5 text-xs font-semibold text-slate-700">
                    📌 {d.vehicleNotes}
                  </p>
                ) : null}
                <p className="mt-1 text-sm font-extrabold tracking-wide text-slate-900 tabular-nums">
                  <MobileText mobile={d.mobile} />
                </p>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <a
                href={telHref(d.mobile)}
                className={buttonClass("success", "lg", "flex-1")}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25c1.1.37 2.3.57 3.6.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.3.2 2.5.57 3.6a1 1 0 01-.25 1L6.6 10.8z" />
                </svg>
                Call {firstName}
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

