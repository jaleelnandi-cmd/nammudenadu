import type { Metadata } from "next";

import { MyBookings } from "@/components/MyBookings";
import { AppShell } from "@/components/ui";

export const metadata: Metadata = { title: "My Bookings" };

export default function MyBookingsPage() {
  return (
    <AppShell title="My Bookings" subtitle="Saved on this phone · no login needed" back="/">
      <MyBookings />
    </AppShell>
  );
}
