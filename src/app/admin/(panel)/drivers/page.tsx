import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const metadata: Metadata = { title: "Manage Drivers", robots: { index: false, follow: false } };

export default function AdminDriversPage() {
  return <AdminWorkspace initialTab="drivers" />;
}
