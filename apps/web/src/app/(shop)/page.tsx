import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { HomeGrid, PlainGrid } from "@/components/catalog";
import { Footer, Header, HomeBar } from "@/components/header";
import { Lookbook } from "@/components/lookbook";
import { getProducts } from "@/lib/server";

export default async function Home() {
  const products = await getProducts();
  const lead = products.find((p) => p.slug === "royal-radiance-necklace") ?? products[0];
  return (
    <>
      <Header />
      {lead && (
        <Link href={`/product/${lead.slug}`} className="relative block h-[108vw] max-h-[560px] overflow-hidden bg-velvet text-cream md:h-[min(70vh,680px)] md:max-h-none md:min-h-[440px]">
          <Image src="/images/hero-tall.webp" alt="" fill priority sizes="100vw" className="object-cover object-[50%_30%] md:hidden" />
          <Image src="/images/hero-wide.webp" alt="" fill priority sizes="100vw" className="hidden object-cover object-[100%_40%] md:block" />
          <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#1c0309]/90 to-transparent px-[1.125rem] pt-24 pb-6 md:inset-y-0 md:right-auto md:flex md:w-1/2 md:flex-col md:justify-center md:bg-none md:pt-0 md:pb-0 md:pl-[max(2.5rem,calc((100vw-1280px)/2+2.5rem))]">
            <span className="block font-display text-[2rem] leading-tight md:text-[clamp(2.8rem,5vw,4.6rem)] md:leading-[1.05]">{lead.name}</span>
            <span className="mt-1 block md:mt-5 md:text-lg">{lead.note}</span>
            <span className="mt-8 hidden self-start border-b border-[#d9bd8c] pb-1 font-semibold md:block">See the necklace</span>
          </span>
        </Link>
      )}
      <HomeBar />
      <main>
        <section className="shell pt-7 md:pt-14">
          <div className="md:text-center">
            <h1 className="text-[2rem] md:text-5xl">Curated Radiance</h1>
            <p className="mt-2 text-soft md:text-lg">Jewellery chosen for its colour: ruby, emerald, sapphire, canary and white.</p>
          </div>
          <Suspense fallback={<div className="pt-24"><PlainGrid products={products.filter((p) => p.featured).slice(0, 8)} /></div>}>
            <HomeGrid products={products} />
          </Suspense>
        </section>
        <Lookbook products={products} />
      </main>
      <Footer />
    </>
  );
}
