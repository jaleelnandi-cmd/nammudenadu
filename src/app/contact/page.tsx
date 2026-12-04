import type { Metadata } from "next";

import { AppShell, CallButton, buttonClass } from "@/components/ui";
import { APP_NAME } from "@/lib/config";
import { CONTACT } from "@/lib/contact";
import { formatMobile } from "@/lib/utils";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <AppShell title="Contact Us" subtitle={`${APP_NAME} · ${CONTACT.orgName}`} back="/">
      <p className="text-sm text-slate-600">
        Questions, feedback or want to join as a driver? Reach us directly.
      </p>

      <ul className="mt-5 space-y-3">
        <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">📞 Mobile</p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900">
            +91 {formatMobile(CONTACT.mobile)}
          </p>
          <div className="mt-3">
            <CallButton mobile={CONTACT.mobile} label="Call now" size="lg" className="w-full" />
          </div>
        </li>

        <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">✉️ Email</p>
          <p className="mt-1 break-all text-base font-semibold text-slate-900">{CONTACT.email}</p>
          <a
            href={`mailto:${CONTACT.email}`}
            className={buttonClass("outline", "lg", "mt-3 w-full")}
          >
            Send email
          </a>
        </li>
      </ul>

      <div className="mt-6 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 ring-1 ring-slate-200">
        {CONTACT.orgName} · {APP_NAME}
      </div>
    </AppShell>
  );
}
