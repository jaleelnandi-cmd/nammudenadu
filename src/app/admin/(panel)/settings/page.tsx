import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/AdminWorkspace";

export const metadata: Metadata = {
  title: "Admin Settings",
  robots: { index: false, follow: false },
};

export default function AdminSettingsPage() {
  return <AdminWorkspace initialTab="settings" />;
}
