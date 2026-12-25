import type { Metadata } from "next";
import { Suspense } from "react";
import { Collections } from "@/components/catalog";
import { Footer } from "@/components/header";
import { getProducts } from "@/lib/server";

export const metadata: Metadata = { title: "Collections", description: "Browse necklaces, rings, earrings and bracelets by stone colour, metal tone and price." };
// Rendered per request so a filtered link arrives already filtered. The catalogue itself stays cached.
export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <>
      <Suspense><Collections products={await getProducts()} /></Suspense>
      <Footer />
    </>
  );
}
