import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin Login", robots: { index: false, follow: false } };

/** Successful sign-in replaces the form with the panel, without route navigation. */
export default function AdminLoginPage() {
  return <AdminWorkspace />;
}
