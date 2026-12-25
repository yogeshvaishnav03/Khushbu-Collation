import { unstable_cache } from "next/cache";
import type { Product } from "./shop";

const hosted = Boolean(process.env.VERCEL) || process.env.EMBED_API === "true";
const fromDatabase = unstable_cache(
  async (): Promise<Product[]> => {
    // Next.js already caches this, and the API's memory cache is not shared with the pages.
    const { loadProducts } = await import("../../../api/src/services/catalog");
    return JSON.parse(JSON.stringify(await loadProducts()));
  },
  ["catalog"],
  { tags: ["catalog"], revalidate: 60 },
);

const base = process.env.API_URL || `http://127.0.0.1:${process.env.API_PORT || 4000}`;

/** The catalogue for server-rendered pages. Kept for a minute, and refreshed at once when the admin saves a change. */
export async function getProducts(): Promise<Product[]> {
  if (hosted) return fromDatabase();
  const reply = await fetch(`${base}/api/products`, { next: { tags: ["catalog"], revalidate: 60 } });
  if (!reply.ok) throw new Error(`The catalogue did not load (${reply.status}).`);
  return reply.json();
}
