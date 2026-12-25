import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(process.cwd(), "../..");
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {
  // Hosting platforms provide these settings as environment variables.
}
const api = process.env.API_URL || `http://127.0.0.1:${process.env.API_PORT || 4000}`;

const hosted = Boolean(process.env.VERCEL) || process.env.EMBED_API === "true";
const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const publicUrl = process.env.PUBLIC_URL || (production ? `https://${production}` : "http://localhost:3000");

const config: NextConfig = {
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  images: { formats: ["image/webp"] },
  env: { STORE_NAME: process.env.STORE_NAME || "Khushbu Collection", PUBLIC_URL: publicUrl },
  rewrites: async () => hosted ? [] : [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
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
