import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const metadata: Metadata = { title: "Manage Directory", robots: { index: false, follow: false } };

export default function AdminListingsPage() {
  return <AdminWorkspace initialTab="listings" />;
}
