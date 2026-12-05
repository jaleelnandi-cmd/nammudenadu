import type { Metadata } from "next";
import { asc, count, eq } from "drizzle-orm";

import { db } from "@/db";
import { directoryListings, towns } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { Alert, AppShell, Button, Field, Input, buttonClass } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Basic Admin", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  credentials: "Incorrect admin username or password. Please try again.",
  fields: "Enter both your admin username and password.",
  origin: "Please open Basic admin login directly from this app before signing in.",
  unavailable: "The server could not sign you in. Please retry shortly.",
};

function BasicLogin({ error, signedOut }: { error?: string; signedOut?: boolean }) {
  return (
    <AppShell title="Admin Panel" subtitle="Basic login · no JavaScript required" back="/">
      <div className="mb-6 text-center">
        <span aria-hidden="true" className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-3xl">🛡️</span>
        <h2 className="mt-4 text-xl font-extrabold">Basic admin login</h2>
        <p className="mt-2 text-sm text-slate-500">Use the same admin username and password. This sign-in works even if the normal page&apos;s scripts do not load.</p>
      </div>
      {error ? <div className="mb-4"><Alert kind="error">{error}</Alert></div> : null}
      {signedOut ? <div className="mb-4"><Alert kind="success">You have signed out.</Alert></div> : null}
      <form action="/admin/sign-in" method="post" className="space-y-4">
        <Field label="Admin Username" required><Input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={64} required /></Field>
        <Field label="Password" required><Input name="password" type="password" autoComplete="current-password" required /></Field>
        <Button type="submit" variant="secondary" size="lg" className="w-full">Login as Admin</Button>
      </form>
      <a href="/admin/login" className="mt-5 block text-center text-sm font-semibold text-emerald-700">Return to standard login</a>
      <p className="mt-4 text-center text-[10px] text-slate-400">Admin access · v5 · Basic mode</p>
    </AppShell>
  );
}

/** Server-rendered fallback: ordinary HTML form, server-verified cookie, no client guard. */
export default async function BasicAdminPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  let admin;
  try { admin = await getCurrentAdmin(); }
  catch { return <BasicLogin error={ERRORS.unavailable} />; }
  if (!admin) {
    const error = typeof query.error === "string" ? ERRORS[query.error] : undefined;
    return <BasicLogin error={error ?? (query.signedin ? "Your browser did not keep the secure sign-in cookie. Allow cookies for this site or use the standard login." : undefined)} signedOut={query.signedout === "1"} />;
  }

  try {
    const [[townCount], [listingCount], recentListings, townRows] = await Promise.all([
      db.select({ value: count() }).from(towns),
      db.select({ value: count() }).from(directoryListings).where(eq(directoryListings.isActive, true)),
      db.select({
        id: directoryListings.id,
        name: directoryListings.name,
        phone: directoryListings.phone,
        category: directoryListings.category,
        isActive: directoryListings.isActive,
      }).from(directoryListings).limit(15),
      db.select({ id: towns.id, name: towns.name, nameMl: towns.nameMl }).from(towns).orderBy(asc(towns.name)),
    ]);

    return (
      <AppShell title="Admin Panel" subtitle={`Signed in as ${admin.username} · Basic mode`} back="/" wide
        right={<form action="/admin/sign-out" method="post"><Button type="submit" variant="outline" size="sm">Logout</Button></form>}>
        <h2 className="text-xl font-extrabold">Directory overview</h2>
        <p className="mt-2 text-sm text-slate-500">Read-only compatibility view. To add or edit directory listings, use the full management panel.</p>
        <a href="/admin" className={buttonClass("primary", "md", "mt-3")}>Open full management panel</a>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
            <p className="text-2xl font-bold">{townCount.value}</p>
            <p className="text-xs text-slate-600">Towns / Villages</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
            <p className="text-2xl font-bold">{listingCount.value}</p>
            <p className="text-xs text-slate-600">Active Listings</p>
          </div>
        </div>
        <h3 className="mb-3 mt-6 font-bold">Towns</h3>
        <ul className="space-y-2">
          {townRows.map((t) => (
            <li key={t.id} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <strong>{t.name}</strong> · {t.nameMl}
            </li>
          ))}
          {townRows.length === 0 ? <li className="text-sm text-slate-500">No towns added yet.</li> : null}
        </ul>
        <h3 className="mb-3 mt-6 font-bold">Directory Listings</h3>
        <ul className="space-y-3">
          {recentListings.map((item) => (
            <li key={item.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <strong>{item.name}</strong>
                <span className={`rounded-full px-2 py-1 text-xs ${item.isActive ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
                  {item.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{getCategory(item.category)?.name ?? item.category} · {item.phone}</p>
            </li>
          ))}
          {recentListings.length === 0 ? <li className="text-sm text-slate-500">No listings added yet.</li> : null}
        </ul>
      </AppShell>
    );
  } catch {
    return (
      <AppShell title="Admin Panel" subtitle={`Signed in as ${admin.username}`} back="/">
        <Alert kind="warning">You are signed in, but directory records could not be loaded.</Alert>
        <a href="/admin/basic" className={buttonClass("primary", "md", "mt-4")}>Retry loading overview</a>
      </AppShell>
    );
  }
}