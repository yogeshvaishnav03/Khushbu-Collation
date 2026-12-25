"use client";

import Link from "next/link";
import { useState } from "react";
import { inr, leadVariant, type Product } from "@/lib/shop";
import { Icon, Photo } from "./ui";

// Where each piece sits in the photograph, in percent.
const SPOTS = [
  { slug: "emerald-diamond-drop-earrings", x: 30, y: 26 },
  { slug: "white-diamond-tennis-bracelet", x: 62, y: 13 },
  { slug: "sapphire-solitaire-ring", x: 58, y: 83 },
  { slug: "red-diamond-solitaire-ring", x: 88, y: 70 },
];

export function Lookbook({ products }: { products: Product[] }) {
  const spots = SPOTS.flatMap((s) => {
    const product = products.find((p) => p.slug === s.slug);
    return product ? [{ ...s, product }] : [];
  });
  const [open, setOpen] = useState(0);
  if (!spots.length) return null;
  return (
    <section className="mt-20 md:mt-28" aria-labelledby="look">
      <div className="shell md:grid md:grid-cols-[1fr_300px] md:items-center md:gap-12">
        <div className="relative -mx-[1.125rem] aspect-[4/3] overflow-hidden bg-[#efe7dc] md:mx-0 md:aspect-[16/9] md:rounded-lg">
          <Photo src="/images/lookbook.webp" alt="Emerald earrings, a white tennis bracelet, a sapphire ring and a red solitaire ring arranged together, all in yellow gold tone" sizes="(min-width: 768px) 900px, 130vw" className="max-md:object-[60%_50%]" />
          <div className="max-md:hidden">
            {spots.map((s, i) => (
              <button key={s.slug} onClick={() => setOpen(i)} aria-pressed={open === i} aria-label={s.product.name} style={{ left: `${s.x}%`, top: `${s.y}%` }}
                className="absolute grid h-11 w-11 -translate-1/2 place-items-center rounded-full">
                <span className={`grid h-7 w-7 place-items-center rounded-full border border-cream shadow-md transition-colors ${open === i ? "bg-gold text-ink" : "bg-cream text-ink"}`}><Icon name={open === i ? "check" : "plus"} size={14} /></span>
              </button>
            ))}
          </div>
        </div>
        <div className="pt-7 md:pt-0">
          <h2 id="look" className="text-[1.8rem] md:text-4xl">Wear them together</h2>
          <ul className="mt-4">
            {spots.map((s, i) => (
              <li key={s.slug} className={`border-b border-taupe transition-colors ${open === i ? "md:border-bronze" : ""}`} onMouseEnter={() => setOpen(i)}>
                <Link href={`/product/${s.slug}?metal=YELLOW_GOLD`} onFocus={() => setOpen(i)} className="block py-3.5 hover:underline hover:decoration-gold hover:underline-offset-4">
                  <span className="block font-semibold">{s.product.name}</span>
                  <span className="text-soft">{inr(leadVariant(s.product, "YELLOW_GOLD").price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
