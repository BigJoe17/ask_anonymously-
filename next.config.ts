import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Pin the project root (a stray lockfile in a parent folder otherwise confuses root detection).
  outputFileTracingRoot: import.meta.dirname,
  // Share-card fonts are read from disk at runtime; make sure they ship with the image routes.
  outputFileTracingIncludes: {
    "/api/messages/[id]/card": ["./assets/fonts/*.woff"],
    "/u/[username]/a/[answerId]/opengraph-image": ["./assets/fonts/*.woff"],
    "/u/[username]/opengraph-image": ["./assets/fonts/*.woff"],
    "/api/profile/card": ["./assets/fonts/*.woff"],
  },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The service worker must always be re-checked so fixes reach installed apps.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
};

export default nextConfig;
