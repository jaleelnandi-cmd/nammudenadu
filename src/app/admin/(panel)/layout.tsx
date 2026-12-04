import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

/** Each entry renders one AdminWorkspace. Sensitive API data remains server-authorized. */
export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return children;
}
