import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const metadata: Metadata = { title: "Manage Towns", robots: { index: false, follow: false } };

export default function AdminTownsPage() {
  return <AdminWorkspace initialTab="towns" />;
}
