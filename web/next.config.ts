import type { NextConfig } from "next";

/** Adresse de l'API Rust ; locale par défaut. */
const API_URL = process.env.DEVPULSE_API ?? "http://127.0.0.1:7878";

const nextConfig: NextConfig = {
  // Tableau de bord entièrement dynamique et local : aucun prérendu utile.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
