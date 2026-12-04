import type { Metadata } from "next";
import { and, asc, count, desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings, drivers } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { formatDateTime } from "@/lib/utils";
import { Alert, AppShell, Button, Field, Input, MobileText, StatusBadge, buttonClass } from "@/components/ui";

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
    const [driverRows, tripRows, [openCount], [activeCount]] = await Promise.all([
      db.select({ id: drivers.id, name: drivers.name, mobile: drivers.mobile, category: drivers.vehicleCategory,
        vehicleNumber: drivers.vehicleNumber, isActive: drivers.isActive }).from(drivers).orderBy(asc(drivers.name)),
      db.select({ id: bookings.id, pickup: bookings.pickupLocation, drop: bookings.dropLocation,
        status: bookings.status, category: bookings.category, createdAt: bookings.createdAt }).from(bookings).orderBy(desc(bookings.createdAt)).limit(20),
      db.select({ value: count() }).from(bookings).where(eq(bookings.status, "open")),
      db.select({ value: count() }).from(bookings).where(and(eq(bookings.status, "locked"))),
    ]);
    return (
      <AppShell title="Admin Panel" subtitle={`Signed in as ${admin.username} · Basic mode`} back="/" wide
        right={<form action="/admin/sign-out" method="post"><Button type="submit" variant="outline" size="sm">Logout</Button></form>}>
        <h2 className="text-xl font-extrabold">Admin overview</h2>
        <p className="mt-2 text-sm text-slate-500">Read-only compatibility view. To add or edit drivers, use the full panel with JavaScript enabled.</p>
        <a href="/admin" className={buttonClass("primary", "md", "mt-3")}>Open full management panel</a>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[{ label: "Total drivers", value: driverRows.length }, { label: "Open requests", value: openCount.value }, { label: "Active trips", value: activeCount.value }].map((item) => (
            <div key={item.label} className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-100"><p className="text-2xl font-bold">{item.value}</p><p className="text-xs text-slate-600">{item.label}</p></div>
          ))}
        </div>
        <h3 className="mb-3 mt-6 font-bold">Drivers</h3>
        <ul className="space-y-3">
          {driverRows.map((driver) => (
            <li key={driver.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2"><strong>{driver.name}</strong><span className={`rounded-full px-2 py-1 text-xs ${driver.isActive ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{driver.isActive ? "Active" : "Inactive"}</span></div>
              <p className="mt-1 text-sm text-slate-600">{getCategory(driver.category)?.name} · {driver.vehicleNumber}</p>
              <p className="mt-1 text-sm"><MobileText mobile={driver.mobile} /></p>
            </li>
          ))}
          {driverRows.length === 0 ? <li className="text-sm text-slate-500">No drivers have been added.</li> : null}
        </ul>
        <h3 className="mb-3 mt-6 font-bold">Recent bookings</h3>
        <ul className="space-y-3">
          {tripRows.map((trip) => (
            <li key={trip.id} className="rounded-2xl border border-slate-200 p-4">
              <StatusBadge status={trip.status} />
              <p className="mt-2 text-sm font-semibold">{trip.pickup} → {trip.drop}</p>
              <p className="mt-1 text-xs text-slate-500">{getCategory(trip.category)?.name} · {formatDateTime(trip.createdAt)}</p>
            </li>
          ))}
          {tripRows.length === 0 ? <li className="text-sm text-slate-500">No bookings yet.</li> : null}
        </ul>
      </AppShell>
    );
  } catch {
    return (
      <AppShell title="Admin Panel" subtitle={`Signed in as ${admin.username}`} back="/">
        <Alert kind="warning">You are signed in, but the driver or booking records could not be loaded.</Alert>
        <a href="/admin/basic" className={buttonClass("primary", "md", "mt-4")}>Retry loading overview</a>
      </AppShell>
    );
  }
}
