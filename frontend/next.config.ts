import type { NextConfig } from "next";

// The browser only talks to this app. It passes /api on to Laravel, so phones and tablets
// on the shop Wi-Fi need one address and no CORS setup.
const api = process.env.API_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  output: process.env.STANDALONE ? "standalone" : undefined,
  devIndicators: false,
  experimental: { proxyTimeout: 180_000 }, // making a shop with sample data can take a minute on a slow disk
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
};

export default nextConfig;
