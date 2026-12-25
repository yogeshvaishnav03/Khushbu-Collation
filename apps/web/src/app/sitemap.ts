import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/server";

export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.PUBLIC_URL;
  return [...["", "/collections", "/about", "/contact"], ...(await getProducts()).map((p) => `/product/${p.slug}`)].map((path) => ({ url: `${base}${path}` }));
}
