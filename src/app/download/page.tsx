import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, buttonClass } from "@/components/ui";
import { AppServerAddress } from "@/components/ApkBaseUrl";
import { InstallPlatforms } from "@/components/InstallPlatforms";

export const metadata: Metadata = {
  title: "Get the app · iPhone, Android & Web",
  description: "Install നമ്മുടെ നാട് (Nammude Nadu) on iPhone, iPad, Android or your computer, or use the community hub on the web.",
};

export default function DownloadPage() {
  return (
    <AppShell title="Get നമ്മുടെ നാട്" subtitle="Nammude Nadu · iPhone · iPad · Android · Web" back="/">
      <InstallPlatforms />
      <AppServerAddress />
      <Link href="/" className={buttonClass("outline", "md", "mt-5 w-full")}>Back to Home</Link>
    </AppShell>
  );
}
