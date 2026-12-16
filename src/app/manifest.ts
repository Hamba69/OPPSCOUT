import type { MetadataRoute } from "next";

/** Lets people add OppScout to their phone's home screen and open it full screen, like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OppScout",
    short_name: "OppScout",
    description: "Jobs, scholarships, grants and internships in Uganda, reviewed by our team and matched to you.",
    id: "/",
    start_url: "/feed",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    categories: ["education", "business", "productivity"],
    background_color: "#fffaf0",
    theme_color: "#fffaf0",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
