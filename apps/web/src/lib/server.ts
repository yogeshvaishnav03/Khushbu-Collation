import type { Product } from "./shop";

const base = process.env.API_URL || `http://127.0.0.1:${process.env.API_PORT || 4000}`;

/** The catalogue for server-rendered pages. Kept for a minute, and refreshed at once when the admin saves a change. */
export async function getProducts(): Promise<Product[]> {
  const reply = await fetch(`${base}/api/products`, { next: { tags: ["catalog"], revalidate: 60 } });
  if (!reply.ok) throw new Error(`The catalogue did not load (${reply.status}).`);
  return reply.json();
}
