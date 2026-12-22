import type { MetadataRoute } from "next";

/** Lets people install ASKLY to their home screen (needed for push on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ASKLY · Ask anything. Say anything.",
    short_name: "ASKLY",
    description: "Anonymous messages and honest questions, in a safe private inbox.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fff4e0",
    theme_color: "#fff4e0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
