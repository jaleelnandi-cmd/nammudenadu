import type { MetadataRoute } from "next";
import { APP_NAME, APP_NAME_EN, APP_TAGLINE, APP_THEME_COLOR } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${APP_NAME} · ${APP_NAME_EN}`,
    short_name: APP_NAME,
    description: APP_TAGLINE,
    lang: "en-IN",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: APP_THEME_COLOR,
    orientation: "any",
    categories: ["navigation", "utilities", "lifestyle"],
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "നാട്ടുവണ്ടി · Vehicle Booking", short_name: "നാട്ടുവണ്ടി", url: "/nattu-vandi", icons: [{ src: "/icons/app-192.png", sizes: "192x192" }] },
      { name: "Services · സർവീസുകൾ", short_name: "Services", url: "/services", icons: [{ src: "/icons/app-192.png", sizes: "192x192" }] },
      { name: "Emergency · അത്യാഹിത നമ്പർ", short_name: "Emergency", url: "/directory/emergency", icons: [{ src: "/icons/app-192.png", sizes: "192x192" }] },
      { name: "Shops · കടകൾ", short_name: "Shops", url: "/directory/shops", icons: [{ src: "/icons/app-192.png", sizes: "192x192" }] },
    ],
  };
}
