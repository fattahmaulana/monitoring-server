import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Isian form kecil: tolak body server action di atas 8 KB.
  experimental: { serverActions: { bodySizeLimit: "8kb" } },
  env: {
    // Versi build: dashboard memuat ulang di antara slide jika server sudah memakai versi baru.
    NEXT_PUBLIC_VERSI: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now()),
  },
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
