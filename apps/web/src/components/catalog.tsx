"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CATEGORIES, inr, leadVariant, METALS, STONES, type Category, type Metal, type Product, type Stone } from "@/lib/shop";
import { Header } from "./header";
import { useStore } from "./store";
import { Icon, Photo, Sheet } from "./ui";

export function ProductCard({ product, metal, priority }: { product: Product; metal?: Metal | null; priority?: boolean }) {
  const { wishlist, toggleWish } = useStore();
  const v = leadVariant(product, metal);
  const saved = wishlist.includes(product.id);
  const soldOut = product.variants.every((x) => x.stock < 1);
  return (
    <li className="group relative">
      <Link href={`/product/${product.slug}${metal ? `?metal=${v.metal}` : ""}`} className="block">
        <span className="relative block aspect-square overflow-hidden rounded-lg bg-[#efe7dc] md:rounded-md">
          <Photo src={v.image} alt={`${product.name} in ${METALS[v.metal].label.toLowerCase()}`} sizes="(min-width: 1024px) 270px, (min-width: 768px) 30vw, 46vw" priority={priority} />
          {soldOut && <span className="absolute bottom-2 left-2 rounded-full bg-cream px-3 py-1 text-xs font-semibold">Sold out</span>}
        </span>
        <span className="mt-3 block leading-snug font-semibold group-hover:underline group-hover:decoration-gold group-hover:underline-offset-4">{product.name}</span>
        <span className="mt-0.5 block text-sm text-soft">{product.note}</span>
        <span className="mt-1 block font-semibold">{inr(v.price)}</span>
      </Link>
      <button onClick={() => toggleWish(product.id, product.name)} aria-pressed={saved} aria-label={`Save ${product.name} to wishlist`} className={`icon-btn absolute top-1 right-1 ${saved ? "text-ruby" : "text-ink"}`}>
        <Icon name="heart" size={20} fill={saved} />
      </button>
    </li>
  );
}

const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
type Filters = { category: Category | null; metal: Metal | null; stones: Stone[]; min: number | null; max: number | null; isNew: boolean };

/** Filters live in the address bar, so Back, reload and shared links all keep them. */
function useFilters() {
  const params = useSearchParams()!;
  const one = <K extends string>(name: string, all: Record<K, unknown>) => {
    const v = params.get(name);
    return v && v in all ? (v as K) : null;
  };
  const number = (name: string) => (/^\d+$/.test(params.get(name) ?? "") ? Number(params.get(name)) : null);
  const filters: Filters = {
    category: one("category", CATEGORIES), metal: one("metal", METALS), stones: params.getAll("stone").filter((s): s is Stone => s in STONES),
    min: number("min"), max: number("max"), isNew: params.get("new") === "1",
  };
  const set = (change: Partial<Filters>) => {
    const f = { ...filters, ...change };
    const q = new URLSearchParams();
    if (f.category) q.set("category", f.category);
    if (f.metal) q.set("metal", f.metal);
    f.stones.forEach((s) => q.append("stone", s));
    if (f.min !== null) q.set("min", String(f.min));
    if (f.max !== null) q.set("max", String(f.max));
    if (f.isNew) q.set("new", "1");
    history.replaceState(null, "", q.size ? `?${q}` : location.pathname);
  };
  return { filters, set };
}

function CategoryChips({ filters, set, only }: { filters: Filters; set: (c: Partial<Filters>) => void; only?: Category[] }) {
  return (
    <>
      <button className="chip" aria-pressed={!filters.category} onClick={() => set({ category: null })}>All</button>
      {(only ?? keys(CATEGORIES)).map((c) => <button key={c} className="chip" aria-pressed={filters.category === c} onClick={() => set({ category: c })}>{CATEGORIES[c]}</button>)}
    </>
  );
}

const GRID = "grid grid-cols-2 gap-x-3.5 gap-y-8 md:gap-x-6 md:gap-y-11";
export function PlainGrid({ products }: { products: Product[] }) {
  return <ul className={`${GRID} md:grid-cols-4`}>{products.map((p) => <ProductCard key={p.id} product={p} />)}</ul>;
}

export function HomeGrid({ products }: { products: Product[] }) {
  const { filters, set } = useFilters();
  const shown = (filters.category ? products.filter((p) => p.category === filters.category) : products.filter((p) => p.featured)).slice(0, 8);
  return (
    <>
      <div className="no-bar -mx-[1.125rem] mt-5 mb-7 flex gap-2.5 overflow-x-auto px-[1.125rem] py-1 md:mx-0 md:mt-7 md:mb-10 md:justify-center">
        <CategoryChips filters={filters} set={set} only={["NECKLACES", "RINGS", "EARRINGS", "BRACELETS"]} />
      </div>
      <PlainGrid products={shown} />
      <p className="mt-10 text-center"><Link href={`/collections${filters.category ? `?category=${filters.category}` : ""}`} className="btn btn-line">See the full collection</Link></p>
    </>
  );
}

function Group({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-b border-taupe py-4">
      <summary className="flex list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        {title}<span className="transition-transform group-open:rotate-180"><Icon name="down" size={18} /></span>
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  );
}

function PriceRange({ low, high, min, max, onChange }: { low: number; high: number; min: number | null; max: number | null; onChange: (min: number | null, max: number | null) => void }) {
  const [a, setA] = useState(min ?? low);
  const [b, setB] = useState(max ?? high);
  useEffect(() => { setA(min ?? low); setB(max ?? high); }, [min, max, low, high]);
  const pct = (n: number) => ((n - low) / Math.max(1, high - low)) * 100;
  const save = () => onChange(a > low ? a : null, b < high ? b : null);
  const shared = { type: "range", min: low, max: high, step: 500, className: "range", onPointerUp: save, onKeyUp: save };
  return (
    <div>
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-champagne" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 bg-bronze" style={{ left: `${pct(a)}%`, right: `${100 - pct(b)}%` }} />
        <input {...shared} aria-label="Lowest price" aria-valuetext={inr(a * 100)} value={a} onChange={(e) => setA(Math.min(+e.target.value, b - 500))} />
        <input {...shared} aria-label="Highest price" aria-valuetext={inr(b * 100)} value={b} onChange={(e) => setB(Math.max(+e.target.value, a + 500))} />
      </div>
      <p className="mt-2 flex justify-between text-sm font-medium"><span>{inr(a * 100)}</span><span>{inr(b * 100)}</span></p>
    </div>
  );
}

export function Collections({ products }: { products: Product[] }) {
  const { filters, set } = useFilters();
  const [sheet, setSheet] = useState(false);
  const prices = products.map((p) => leadVariant(p).price / 100);
  const low = Math.floor(Math.min(...prices, 10000) / 1000) * 1000;
  const high = Math.ceil(Math.max(...prices, 20000) / 1000) * 1000;

  const shown = products.filter((p) => {
    const price = leadVariant(p, filters.metal).price / 100;
    return (
      (!filters.category || p.category === filters.category) &&
      (!filters.metal || p.variants.some((v) => v.metal === filters.metal)) &&
      (!filters.stones.length || filters.stones.some((s) => p.stones.includes(s))) &&
      (filters.min === null || price >= filters.min) && (filters.max === null || price <= filters.max) &&
      (!filters.isNew || p.isNew)
    );
  });
  const extra = Number(Boolean(filters.metal)) + filters.stones.length + Number(filters.min !== null || filters.max !== null) + Number(filters.isNew);
  const clearExtra = () => set({ metal: null, stones: [], min: null, max: null, isNew: false });

  const metals = keys(METALS).map((m) => (
    <button key={m} className="chip gap-2" aria-pressed={filters.metal === m} onClick={() => set({ metal: filters.metal === m ? null : m })}>
      <span className="h-4 w-4 rounded-full border border-ink/20" style={{ background: METALS[m].swatch }} />{METALS[m].short}
    </button>
  ));
  const stones = keys(STONES).map((s) => (
    <button key={s} className="chip gap-2" aria-pressed={filters.stones.includes(s)} onClick={() => set({ stones: filters.stones.includes(s) ? filters.stones.filter((x) => x !== s) : [...filters.stones, s] })}>
      <span className="h-4 w-4 rounded-full border border-ink/25" style={{ background: STONES[s].color }} />{STONES[s].label.split(" ")[0]}
    </button>
  ));
  const price = <PriceRange low={low} high={high} min={filters.min} max={filters.max} onChange={(min, max) => set({ min, max })} />;
  const fresh = <button className="chip" aria-pressed={filters.isNew} onClick={() => set({ isNew: !filters.isNew })}>New arrivals only</button>;

  return (
    <>
      <Header title="Collections" action={<button className="icon-btn relative" aria-label="Filter" onClick={() => setSheet(true)}><Icon name="filter" />{extra > 0 && <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-gold" />}</button>} />
      <div className="no-bar flex gap-2.5 overflow-x-auto px-[1.125rem] py-4 md:hidden">
        <CategoryChips filters={filters} set={set} />
        <button className="chip gap-1.5" onClick={() => setSheet(true)}>Filter{extra > 0 && ` (${extra})`}</button>
      </div>

      <main className="shell gap-10 md:grid md:grid-cols-[210px_1fr] md:pt-12 lg:gap-14">
        <aside className="hidden md:block" aria-label="Filters">
          <Group title="Type" open><div className="flex flex-col items-start gap-2"><CategoryChips filters={filters} set={set} /></div></Group>
          <Group title="Gemstone color" open><div className="flex flex-wrap gap-2">{stones}</div></Group>
          <Group title="Metal tone" open={Boolean(filters.metal)}><div className="flex flex-wrap gap-2">{metals}</div></Group>
          <Group title="Price" open={filters.min !== null || filters.max !== null}>{price}</Group>
          <div className="py-4">{fresh}</div>
        </aside>
        <section>
          <div className="mb-5 hidden items-end justify-between md:flex">
            <h1 className="text-4xl">{filters.isNew ? "New arrivals" : filters.category ? CATEGORIES[filters.category] : "Collections"}</h1>
            <p className="text-soft" aria-live="polite">{shown.length} {shown.length === 1 ? "piece" : "pieces"}</p>
          </div>
          {shown.length ? (
            <ul className={`${GRID} md:grid-cols-3 lg:grid-cols-4`}>{shown.map((p, i) => <ProductCard key={p.id} product={p} metal={filters.metal} priority={i < 4} />)}</ul>
          ) : (
            <div className="panel text-center">
              <p className="font-display text-xl">No pieces match these filters</p>
              <button className="btn btn-line mt-4" onClick={() => { clearExtra(); history.replaceState(null, "", location.pathname); }}>Clear filters</button>
            </div>
          )}
        </section>
      </main>

      <Sheet open={sheet} onClose={() => setSheet(false)} side="bottom" label="Filter">
        <div className="p-5 pb-7">
          <div className="flex items-center justify-between"><h2 className="text-2xl">Filter</h2><button className="icon-btn" aria-label="Close filter" onClick={() => setSheet(false)}><Icon name="close" /></button></div>
          <h3 className="mt-5 mb-3 font-sans text-base font-semibold">Metal</h3><div className="flex flex-wrap gap-2">{metals}</div>
          <h3 className="mt-6 mb-3 font-sans text-base font-semibold">Stone color</h3><div className="flex flex-wrap gap-2">{stones}</div>
          <h3 className="mt-6 mb-3 font-sans text-base font-semibold">Price</h3>{price}
          <div className="mt-6">{fresh}</div>
          <div className="mt-7 grid grid-cols-[auto_1fr] gap-3">
            <button className="btn btn-line" onClick={clearExtra}>Clear</button>
            <button className="btn" onClick={() => setSheet(false)}>Show {shown.length} {shown.length === 1 ? "piece" : "pieces"}</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
