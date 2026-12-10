import { ScrollingNoticeBanner } from "@/components/ScrollingNoticeBanner";
import { IntroSplashOverlay } from "@/components/IntroSplashOverlay";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PwaProvider } from "@/components/PwaProvider";
import { APP_NAME, APP_TAGLINE, APP_THEME_COLOR } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  applicationName: APP_NAME,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/app-192.png", sizes: "192x192", type: "image/png" }, { url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/icons/app-192.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: APP_NAME },
  // Next 16 emits the standard mobile-web-app-capable tag; retain Apple's
  // explicit opt-in too for supported older iPhone/iPad standalone installs.
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: true },
};

export const viewport: Viewport = {
  themeColor: APP_THEME_COLOR,
  width: "device-width", initialScale: 1, viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
<head>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700;800&family=Manjari:wght@400;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
</head>
      <body className="min-h-dvh bg-slate-100 text-slate-900 antialiased">
        <ScrollingNoticeBanner page="main" />
        <IntroSplashOverlay />
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}



