import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DriverLoginForm } from "@/components/DriverLoginForm";
import { AppShell } from "@/components/ui";
import { getCurrentDriver } from "@/lib/auth";

export const metadata: Metadata = { title: "Driver Login" };
export const dynamic = "force-dynamic";

export default async function DriverLoginPage() {
  // Persistent auto-login: a valid session skips the login screen entirely.
  const driver = await getCurrentDriver();
  if (driver) redirect("/driver");

  return (
    <AppShell title="Driver Portal" subtitle="Login with admin-issued credentials" back="/">
      <div className="mb-6 flex flex-col items-center text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-900 text-4xl shadow-lg" aria-hidden="true">
          🧑‍✈️
        </span>
        <h2 className="mt-4 text-xl font-extrabold text-slate-900">Welcome, Driver</h2>
        <p className="mt-1 text-sm text-slate-500">
          See live booking requests for your vehicle type and lock orders instantly.
        </p>
      </div>
      <DriverLoginForm />
    </AppShell>
  );
}
