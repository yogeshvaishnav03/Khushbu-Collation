"use client";

import { useEffect, useRef, useState } from "react";
import { inr, leadVariant, METALS, STONES, type Metal, type Product } from "@/lib/shop";
import { useStore } from "./store";
import { Icon, Photo } from "./ui";

export function ProductView({ product }: { product: Product }) {
  const { add, notify, wishlist, toggleWish } = useStore();
  const [variant, setVariant] = useState(() => leadVariant(product));
  const [slide, setSlide] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  // The first photo always shows the chosen metal tone.
  const photos = [variant.image, ...product.images.filter((i) => !product.variants.some((v) => v.image === i))];
  const saved = wishlist.includes(product.id);

  useEffect(() => {
    const asked = new URLSearchParams(location.search).get("metal") as Metal | null;
    if (asked) setVariant(leadVariant(product, asked));
  }, [product]);
  const go = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: "smooth" });
  const choose = (metal: Metal) => {
    setVariant(product.variants.find((v) => v.metal === metal)!);
    go(0);
    history.replaceState(null, "", `?metal=${metal}`);
  };
  const addToBag = () => {
    const ok = add(variant.id, variant.stock);
    notify(ok ? { text: "Added to bag", link: { href: "/bag", label: "View bag" } } : { text: "Your bag already has all we have in this tone", link: { href: "/bag", label: "View bag" } });
  };
  const button = <button className="btn w-full" disabled={variant.stock < 1} onClick={addToBag}>{variant.stock < 1 ? "Sold out in this tone" : "Add to Bag"}</button>;

  return (
    <div className="md:shell md:grid md:grid-cols-[1.15fr_1fr] md:gap-14 md:pt-10">
      <div className="md:sticky md:top-[116px] md:self-start">
        <div className="relative">
          <div ref={strip} onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
            className="no-bar flex snap-x snap-mandatory overflow-x-auto bg-[#efe7dc] md:rounded-lg" tabIndex={0} role="region" aria-label="Photos">
            {photos.map((src, i) => (
              <div key={i} className="relative aspect-square w-full flex-none snap-start">
                <Photo src={src} alt={i ? `${product.name}, view ${i + 1}` : `${product.name} in ${METALS[variant.metal].label.toLowerCase()}`} sizes="(min-width: 768px) 640px, 100vw" priority={i === 0} />
              </div>
            ))}
          </div>
          {photos.length > 1 && (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1 md:hidden">
              {photos.map((_, i) => <button key={i} aria-label={`Photo ${i + 1}`} aria-current={slide === i} onClick={() => go(i)} className="p-1.5"><span className={`block h-2 w-2 rounded-full border border-ink/40 ${slide === i ? "bg-ink" : "bg-cream"}`} /></button>)}
            </div>
          )}
        </div>
        {photos.length > 1 && (
          <div className="mt-3 hidden gap-3 md:flex">
            {photos.map((src, i) => (
              <button key={i} onClick={() => go(i)} aria-label={`Photo ${i + 1}`} aria-current={slide === i} className="relative h-20 w-20 overflow-hidden rounded-md outline-offset-2 aria-[current=true]:ring-2 aria-[current=true]:ring-bronze">
                <Photo src={src} alt="" sizes="80px" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-[1.125rem] pt-6 md:px-0 md:pt-2">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[1.9rem] md:text-[2.6rem]">{product.name}</h1>
          <button onClick={() => toggleWish(product.id, product.name)} aria-pressed={saved} aria-label="Save to wishlist" className={`icon-btn ${saved ? "text-ruby" : ""}`}><Icon name="heart" fill={saved} /></button>
        </div>
        <p className="mt-2 text-xl font-semibold" aria-live="polite">{inr(variant.price)}</p>

        <fieldset className="mt-7">
          <legend className="font-semibold">Metal tone: <span className="font-normal">{METALS[variant.metal].label}</span></legend>
          <div className="mt-3 flex gap-3">
            {product.variants.map((v) => (
              <label key={v.id} className="relative grid h-12 w-12 place-items-center rounded-xl border-2 border-transparent has-checked:border-bronze has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                <input type="radio" name="metal" className="absolute inset-0 cursor-pointer opacity-0" checked={v.id === variant.id} onChange={() => choose(v.metal)} aria-label={METALS[v.metal].label} />
                <span className="h-9 w-9 rounded-lg border border-ink/15" style={{ background: METALS[v.metal].swatch }} />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-6">
          <p className="font-semibold">Gemstone color</p>
          <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2">
            {product.stones.map((s) => <li key={s} className="flex items-center gap-2"><span className="h-5 w-5 rounded-full border border-ink/25" style={{ background: STONES[s].color }} />{STONES[s].label}</li>)}
          </ul>
        </div>

        {variant.stock > 0 && variant.stock <= 3 && <p className="mt-6 font-semibold text-ruby">Only {variant.stock} left in this tone</p>}
        <div className="mt-7 hidden md:block">{button}</div>
        <h2 className="mt-8 text-xl">Description</h2>
        <p className="mt-2 max-w-prose">{product.description}</p>
        <h2 className="mt-8 text-xl">Details and care</h2>
        <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5 marker:text-bronze">{product.details.map((d) => <li key={d}>{d}</li>)}</ul>
        <p className="mt-6 text-sm text-soft">Artificial jewellery. SKU {variant.sku}</p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-taupe bg-cream px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] md:hidden">{button}</div>
    </div>
  );
}
