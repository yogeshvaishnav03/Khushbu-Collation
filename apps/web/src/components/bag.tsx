"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, inr, messageOf, METALS, type Metal } from "@/lib/shop";
import { useStore } from "./store";
import { Icon, Photo, Stepper } from "./ui";

export type Quote = {
  items: { variantId: string; quantity: number; stock: number; price: number; metal: Metal; image: string; name: string; slug: string }[];
  subtotal: number; discount: number; shipping: number; total: number; promoError: string | null; paymentMode: "razorpay" | "demo" | "none";
};

/** Live prices and stock for the bag. Totals are always worked out by the server. */
export function useQuote() {
  const { lines, promo, ready, setBag, notify } = useStore();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  const body = JSON.stringify({ items: lines, promoCode: promo || undefined });
  useEffect(() => {
    if (!ready || !lines.length) return setQuote(null);
    let current = true;
    api<Quote>("/bag/quote", { body: JSON.parse(body) }).then(
      (q) => {
        if (!current) return;
        setQuote(q);
        setError("");
        if (q.items.length < lines.length) {
          setBag({ lines: lines.filter((l) => q.items.some((i) => i.variantId === l.variantId)) });
          notify({ text: "A piece is no longer available and was removed from your bag" });
        }
      },
      (e) => current && setError(messageOf(e)),
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, ready, tries]);
  return { quote, error, retry: useCallback(() => setTries((t) => t + 1), []) };
}

export function Summary({ quote, children }: { quote: Quote; children?: ReactNode }) {
  const { giftBox } = useStore();
  const row = "flex justify-between gap-4";
  return (
    <section className="panel" aria-label="Order summary">
      <h2 className="text-2xl">Order Summary</h2>
      <dl className="mt-4 space-y-2.5 border-t border-champagne pt-4" aria-live="polite">
        <div className={row}><dt>Subtotal</dt><dd className="tabular-nums">{inr(quote.subtotal)}</dd></div>
        {quote.discount > 0 && <div className={`${row} font-medium text-emerald`}><dt>Promo discount</dt><dd className="tabular-nums">−{inr(quote.discount)}</dd></div>}
        {giftBox && <div className={row}><dt>Complimentary Gift Box</dt><dd className="tabular-nums">{inr(0)}</dd></div>}
        <div className={row}><dt>Delivery</dt><dd className="tabular-nums">{quote.shipping ? inr(quote.shipping) : "Free"}</dd></div>
        <div className={`${row} border-t border-champagne pt-3.5 text-lg font-bold`}><dt>Total</dt><dd className="tabular-nums">{inr(quote.total)}</dd></div>
      </dl>
      {children}
    </section>
  );
}

function Promo({ error }: { error: string | null }) {
  const { promo, setBag } = useStore();
  const [code, setCode] = useState("");
  if (promo && !error)
    return <p className="mt-5 flex items-center justify-between rounded-md border border-champagne px-3 py-2"><span><strong>{promo}</strong> applied</span><button className="link text-sm" onClick={() => setBag({ promo: "" })}>Remove</button></p>;
  return (
    <form className="mt-5" onSubmit={(e) => { e.preventDefault(); setBag({ promo: code.trim().toUpperCase() }); }}>
      <label htmlFor="promo" className="text-sm font-semibold">Promo code</label>
      <div className="mt-1.5 flex gap-2">
        <input id="promo" className="input min-w-0 uppercase" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" aria-invalid={Boolean(promo && error)} />
        <button className="btn btn-line btn-small min-h-12" disabled={!code.trim()}>Apply</button>
      </div>
      {promo && error && <p className="error" role="alert">{promo}: {error}</p>}
    </form>
  );
}

export function BagView() {
  const { lines, count, ready, giftBox, setQuantity, setBag } = useStore();
  const { quote, error, retry } = useQuote();
  const router = useRouter();

  if (!ready || (lines.length > 0 && !quote && !error)) return <p className="py-24 text-center text-soft">Loading your bag</p>;
  if (!lines.length)
    return (
      <div className="py-20 text-center">
        <h1 className="text-3xl">Your bag is empty</h1>
        <p className="mt-2 text-soft">Pieces you add will wait here for you.</p>
        <Link href="/collections" className="btn mt-7">Browse the collection</Link>
      </div>
    );
  if (!quote) return <div className="py-20 text-center"><p>{error}</p><button className="btn btn-line mt-5" onClick={retry}>Try again</button></div>;

  const items = lines.flatMap((l) => {
    const item = quote.items.find((i) => i.variantId === l.variantId);
    return item ? [{ ...item, quantity: l.quantity }] : [];
  });
  const short = items.filter((i) => i.quantity > i.stock);
  return (
    <div className="gap-14 md:grid md:grid-cols-[1fr_380px] md:items-start">
      <div>
        <h1 className="border-b border-taupe pb-4 text-[1.8rem] md:text-4xl">Your Bag <span className="font-sans text-base font-normal text-soft">({count} {count === 1 ? "item" : "items"})</span></h1>
        <ul>
          {items.map((i) => (
            <li key={i.variantId} className="relative flex gap-4 border-b border-taupe py-5 md:gap-6">
              <Link href={`/product/${i.slug}?metal=${i.metal}`} className="relative h-28 w-28 flex-none overflow-hidden rounded-lg md:h-32 md:w-32"><Photo src={i.image} alt="" sizes="128px" /></Link>
              <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-6">
                <div className="flex-1 pr-9 md:pr-0">
                  <Link href={`/product/${i.slug}?metal=${i.metal}`} className="leading-snug font-semibold hover:underline">{i.name}</Link>
                  <p className="text-sm text-soft">{METALS[i.metal].label}</p>
                  <p className="mt-1 font-semibold">{inr(i.price * i.quantity)}{i.quantity > 1 && <span className="text-sm font-normal text-soft"> ({inr(i.price)} each)</span>}</p>
                  {i.quantity > i.stock && <p className="error">{i.stock ? `Only ${i.stock} left. Lower the quantity to continue.` : "Sold out. Remove it to continue."}</p>}
                </div>
                <div className="mt-3 md:mt-0"><Stepper name={i.name} quantity={i.quantity} max={Math.min(i.stock, 20)} onChange={(n) => setQuantity(i.variantId, n)} /></div>
              </div>
              <button className="icon-btn absolute top-3 -right-2 md:static md:self-center" aria-label={`Remove ${i.name}`} onClick={() => setQuantity(i.variantId, 0)}><Icon name="close" size={18} /></button>
            </li>
          ))}
        </ul>
        <label className="flex items-start gap-3 py-5">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-bronze" checked={giftBox} onChange={(e) => setBag({ giftBox: e.target.checked })} />
          <span><strong className="font-semibold">Pack in a velvet gift box</strong><br /><span className="text-soft">Complimentary with every order.</span></span>
        </label>
      </div>
      <div className="mt-4 md:sticky md:top-[108px] md:mt-0">
        <Summary quote={quote}>
          <Promo error={quote.promoError} />
          <button className="btn mt-5 w-full" disabled={short.length > 0} onClick={() => router.push("/checkout")}>Proceed to Checkout</button>
          {error && <p className="error" role="alert">{error}</p>}
        </Summary>
      </div>
    </div>
  );
}
