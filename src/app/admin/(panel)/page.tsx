import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const metadata: Metadata = { title: "Admin Panel", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminWorkspace />;
}
