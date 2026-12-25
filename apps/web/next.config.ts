import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(process.cwd(), "../..");
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {
  // Hosting platforms provide these settings as environment variables.
}
const api = process.env.API_URL || `http://127.0.0.1:${process.env.API_PORT || 4000}`;

const config: NextConfig = {
  turbopack: { root },
  poweredByHeader: false,
  images: { formats: ["image/webp"] },
  env: { STORE_NAME: process.env.STORE_NAME || "Khushbu Collection", PUBLIC_URL: process.env.PUBLIC_URL || "http://localhost:3000" },
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};
export default config;
