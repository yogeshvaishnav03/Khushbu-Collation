"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, CATEGORIES, inr, leadVariant, METALS, STONES, STORE, type Product } from "@/lib/shop";
import { useStore } from "./store";
import { Icon, Photo, Sheet, Wordmark } from "./ui";

const DRAWER = [
  ["/collections?new=1", "New arrivals"],
  ["/collections", "Collections"],
  ["/about", "About"],
  ["/contact", "Contact"],
  ["/account", "Account"],
];

function BagLink() {
  const { count } = useStore();
  return (
    <Link href="/bag" className="icon-btn relative" aria-label={`Shopping bag, ${count} ${count === 1 ? "item" : "items"}`}>
      <Icon name="bag" />
      {count > 0 && <span className="absolute top-0.5 right-0 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-gold px-1 text-[.7rem] font-bold text-ink">{count}</span>}
    </Link>
  );
}

function MenuButton() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button className="icon-btn" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" /></button>
      <Sheet open={open} onClose={() => setOpen(false)} side="left" label="Menu">
        <div className="flex h-full flex-col p-5">
          <button className="icon-btn -ml-2" aria-label="Close menu" onClick={() => setOpen(false)}><Icon name="close" /></button>
          <nav className="mt-6 flex flex-col">
            {DRAWER.map(([href, label]) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="border-b border-taupe py-3.5 font-display text-2xl hover:text-bronze-text">{label}</Link>
            ))}
          </nav>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.webp" alt="" width={190} height={212} className="mx-auto mt-auto pt-8" />
        </div>
      </Sheet>
    </>
  );
}

function SearchButton() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [failed, setFailed] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (open && !products) api<Product[]>("/products").then((p) => (setProducts(p), setFailed(false)), () => setFailed(true));
  }, [open, products]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    if (!products || !words.length) return [];
    return products.flatMap((p) => {
      const about = [p.name, p.note, CATEGORIES[p.category], ...p.stones.map((s) => STONES[s].label)].join(" ").toLowerCase();
      // A metal word such as "rose" also picks which tone the result shows.
      const metals = p.variants.filter((v) => words.some((w) => w.length > 2 && METALS[v.metal].label.toLowerCase().includes(w)));
      const ok = words.every((w) => about.includes(w) || p.variants.some((v) => METALS[v.metal].label.toLowerCase().includes(w)));
      return ok ? [{ product: p, variant: leadVariant(p, metals.length === 1 ? metals[0].metal : null) }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, query]);

  return (
    <>
      <button className="icon-btn" aria-label="Search" onClick={() => setOpen(true)}><Icon name="search" /></button>
      <Sheet open={open} onClose={() => setOpen(false)} side="top" label="Search">
        <div className="shell py-5 md:py-8">
          <div className="flex items-center gap-3 border-b border-ink">
            <Icon name="search" />
            <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, stone or metal tone" aria-label="Search the collection"
              className="min-w-0 flex-1 bg-transparent py-3 font-display text-xl outline-none placeholder:text-soft md:text-2xl [&::-webkit-search-cancel-button]:hidden" />
            <button className="icon-btn" aria-label="Close search" onClick={() => setOpen(false)}><Icon name="close" /></button>
          </div>
          {failed && <p className="py-6">Search could not load. Close it and try again.</p>}
          {!words.length && (
            <div className="flex flex-wrap gap-2 py-6">
              {["Ruby", "Emerald", "Sapphire", "Rose gold", "Earrings"].map((s) => <button key={s} className="chip" onClick={() => setQuery(s)}>{s}</button>)}
            </div>
          )}
          {words.length > 0 && products && !results.length && <p className="py-6">Nothing matches “{query}”. Try a stone colour such as ruby, or a type such as rings.</p>}
          <ul className="grid gap-x-8 py-4 md:grid-cols-2" aria-live="polite">
            {results.slice(0, 10).map(({ product: p, variant: v }) => (
              <li key={p.id}>
                <Link href={`/product/${p.slug}?metal=${v.metal}`} onClick={() => setOpen(false)} className="flex items-center gap-4 border-b border-taupe py-3 hover:bg-linen">
                  <span className="relative h-16 w-16 flex-none overflow-hidden rounded-md"><Photo src={v.image} alt="" sizes="64px" /></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{p.name}</span><span className="text-sm text-soft">{METALS[v.metal].label}</span></span>
                  <span className="font-semibold">{inr(v.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}

/** Goes back so filters and scroll position survive. Falls back to a page when the visitor arrived directly. */
function BackButton({ fallback, className = "" }: { fallback: string; className?: string }) {
  const router = useRouter();
  return (
    <button className={`icon-btn ${className}`} aria-label="Back" onClick={() => (history.length > 1 && sessionStorage.getItem("kc-inside") ? router.back() : router.push(fallback))}>
      <Icon name="back" />
    </button>
  );
}
export function MarkInside() {
  const pathname = usePathname();
  const [first] = useState(pathname);
  useEffect(() => {
    if (pathname !== first) sessionStorage.setItem("kc-inside", "1");
  }, [pathname, first]);
  return null;
}

/** Home on desktop follows the board: the navigation bar sits under the photograph and sticks when you scroll. */
export function HomeBar() {
  const link = "border-b-2 border-transparent py-1 hover:border-champagne aria-[current=page]:border-gold";
  return (
    <header className="sticky top-0 z-30 hidden border-b border-taupe bg-cream md:block">
      <div className="shell flex h-[68px] items-center">
        <div className="flex-1"><Link href="/" aria-label={STORE}><Wordmark className="text-[.82rem]" /></Link></div>
        <nav className="flex gap-10 font-medium">
          <Link href="/" aria-current="page" className={link}>Home</Link>
          <Link href="/collections" className={link}>Collections</Link>
          <Link href="/about" className={link}>About</Link>
          <Link href="/contact" className={link}>Contact</Link>
        </nav>
        <div className="flex flex-1 justify-end">
          <Link href="/account" className="icon-btn" aria-label="Account"><Icon name="user" /></Link>
          <SearchButton /><BagLink />
        </div>
      </div>
    </header>
  );
}

export function Header({ title, fallback = "/", overlay = false, action }: { title?: string; fallback?: string; overlay?: boolean; action?: ReactNode }) {
  return (
    <>
      {/* Phone: wordmark on Home, back arrow and screen title elsewhere */}
      <header className={`z-30 grid h-16 w-full grid-cols-[1fr_auto_1fr] items-center px-2 md:hidden ${overlay ? "absolute top-0" : "sticky top-0 border-b border-taupe bg-cream"}`}>
        <div>{title || overlay ? <BackButton fallback={fallback} className={overlay ? "bg-cream/85" : ""} /> : <MenuButton />}</div>
        {title ? <p className="font-display text-[1.35rem]">{title}</p> : overlay ? <span /> : <Link href="/" aria-label={STORE}><Wordmark className="text-[.95rem]" /></Link>}
        <div className="flex justify-end">
          {action ?? (!title && !overlay && <SearchButton />)}
          <span className={overlay ? "rounded-full bg-cream/85" : ""}><BagLink /></span>
        </div>
      </header>
      {(title || overlay) && (
        <header className={`sticky top-0 z-30 hidden border-b border-taupe bg-cream md:block`}>
          <div className="shell grid h-[84px] grid-cols-[1fr_auto_1fr] items-center">
            <div className="-ml-2.5"><MenuButton /></div>
            <Link href="/" aria-label={`${STORE}, home`}><Wordmark className="text-[1.08rem]" /></Link>
            <div className="-mr-2.5 flex justify-end"><Link href="/account" className="icon-btn" aria-label="Account"><Icon name="user" /></Link><SearchButton /><BagLink /></div>
          </div>
        </header>
      )}
    </>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 bg-velvet text-[#eadfce] md:mt-28">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr] md:py-16">
        <div>
          <Wordmark className="text-[1.15rem] text-[#d9bd8c]" />
          <p className="mt-5 max-w-sm">Artificial jewellery in ruby, emerald, sapphire and white, finished in three metal tones and packed in a velvet box.</p>
        </div>
        <nav aria-label="Shop" className="flex flex-col items-start gap-1">
          {(Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).map((c) => <Link key={c} href={`/collections?category=${c}`} className="py-1 hover:underline">{CATEGORIES[c]}</Link>)}
        </nav>
        <nav aria-label="Store" className="flex flex-col items-start gap-1">
          <Link href="/about" className="py-1 hover:underline">About</Link>
          <Link href="/contact" className="py-1 hover:underline">Contact</Link>
          <Link href="/account" className="py-1 hover:underline">Your account and orders</Link>
        </nav>
      </div>
    </footer>
  );
}
