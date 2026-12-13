import type { MetadataRoute } from "next";
import { APP_DESCRIPTION, APP_THEME_COLOR } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Local Numbers",
    short_name: "Local Numbers",
    description: ${APP_DESCRIPTION} — Local Numbers,
    start_url: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: APP_THEME_COLOR,
    icons: [
      {
        src: "/app-icon.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
