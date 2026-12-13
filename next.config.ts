import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Copied components read these; the demo never contacts Supabase.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "https://demo.invalid",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo",
  },
  images: { unoptimized: true },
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
