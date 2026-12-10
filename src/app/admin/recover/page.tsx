import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminRecoverForm } from "@/components/AdminRecoverForm";
import { AppShell } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin Recovery" };
export const dynamic = "force-dynamic";

export default async function AdminRecoverPage() {
  const admin = await getCurrentAdmin();
  if (admin) redirect("/admin");

  return (
    <AppShell title="Admin Recovery" subtitle="Restore admin ID or password" back="/admin/login">
      <div className="mb-6 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl" aria-hidden="true">
          ðŸ”
        </span>
        <p className="mt-3 text-sm text-slate-500">
          Verify with the registered recovery mobile number to reset your admin ID or password.
        </p>
      </div>
      <AdminRecoverForm />
    </AppShell>
  );
}

