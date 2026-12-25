import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header } from "@/components/header";
import { STORE } from "@/lib/shop";

export const metadata: Metadata = { title: "About", description: "What we make, how it is made and how to look after it." };

export default function Page() {
  return (
    <>
      <Header title="About" />
      <main className="shell pt-6 md:pt-16">
        <div className="grid gap-9 md:grid-cols-2 md:items-center md:gap-16">
          <div className="relative aspect-square overflow-hidden rounded-lg bg-velvet"><Image src="/images/hero-close.webp" alt="Close view of the Royal Radiance Necklace on burgundy velvet" fill priority sizes="(min-width: 768px) 560px, 92vw" className="object-cover" /></div>
          <div className="max-w-xl">
            <h1 className="text-[2.1rem] md:text-5xl">Colour you can wear every day</h1>
            <p className="mt-5 text-lg">{STORE} makes artificial jewellery. The stones are simulated ruby, emerald, sapphire and diamond, so you can wear a full collar of colour to a wedding, and again to dinner the week after.</p>
            <p className="mt-4 text-lg">Every design comes in yellow gold, rose gold and silver tone. Choose the one that matches what you already own.</p>
            <Link href="/collections" className="btn mt-8">Browse the collection</Link>
          </div>
        </div>
        <section className="mt-16 max-w-2xl md:mt-24">
          <h2 className="text-[1.8rem] md:text-4xl">Looking after your pieces</h2>
          <ul className="mt-5 list-disc space-y-2 pl-5 text-lg marker:text-bronze">
            <li>Put jewellery on last, after perfume, cream and hair spray.</li>
            <li>Take it off before washing, swimming or exercise.</li>
            <li>Wipe it with a soft dry cloth, then store it in its velvet box.</li>
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
