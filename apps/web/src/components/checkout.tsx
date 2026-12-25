"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, inr, messageOf, METALS, STATES, STORE } from "@/lib/shop";
import { Summary, useQuote } from "./bag";
import { useStore } from "./store";
import { Field, Photo } from "./ui";

type Address = { id: string; name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };
type Placed = { number: string; token: string; payment: { mode: "demo" } | { mode: "razorpay"; keyId: string; gatewayOrderId: string; amount: number } };
type RazorpayProof = { razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const BLANK = { email: "", name: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" };

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("The payment window could not load. Check your connection and try again."));
    document.head.append(script);
  });
}

export function AddressFields({ form, set, errors, prefix = "" }: { form: Record<string, string>; set: (name: string, value: string) => void; errors: Record<string, string>; prefix?: string }) {
  const field = (name: string) => ({ value: form[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(name, e.target.value), error: errors[prefix + name], name });
  return (
    <>
      <Field label="Full name" autoComplete="name" required {...field("name")} />
      <Field label="Mobile number" type="tel" autoComplete="tel" inputMode="tel" required {...field("phone")} />
      <div className="md:col-span-2"><Field label="House number and street" autoComplete="address-line1" required {...field("line1")} /></div>
      <div className="md:col-span-2"><Field label="Area or landmark (optional)" autoComplete="address-line2" {...field("line2")} /></div>
      <Field label="PIN code" autoComplete="postal-code" inputMode="numeric" maxLength={6} required {...field("pincode")} />
      <Field label="City" autoComplete="address-level2" required {...field("city")} />
      <div>
        <label className="block"><span className="mb-1.5 block text-[.9rem] font-semibold">State</span>
          <select className="input" autoComplete="address-level1" required value={form.state} aria-invalid={Boolean(errors[prefix + "state"])} onChange={(e) => set("state", e.target.value)}>
            <option value="">Choose a state</option>{STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {errors[prefix + "state"] && <p className="error">{errors[prefix + "state"]}</p>}
      </div>
    </>
  );
}

export function CheckoutView() {
  const { lines, promo, giftBox, ready, clear } = useStore();
  const { quote, error: quoteError, retry } = useQuote();
  const router = useRouter();
  const [form, setForm] = useState(BLANK);
  const [saved, setSaved] = useState<Address[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [done, setDone] = useState(false);
  const set = (name: string, value: string) => setForm((f) => ({ ...f, [name]: value }));

  useEffect(() => {
    api<{ name: string; email: string; addresses: Address[] }>("/account").then(
      (a) => {
        setSaved(a.addresses);
        const { id: _id, ...first } = a.addresses[0] ?? { id: "", name: a.name };
        setForm((f) => (f.email || f.name ? f : { ...f, ...first, email: a.email }));
      },
      () => {}, // not signed in: guests check out too
    );
  }, []);

  async function finish(order: Placed, proof?: RazorpayProof) {
    await api(`/orders/${order.number}/pay`, { body: { token: order.token, ...proof } });
    setDone(true);
    clear();
    router.replace(`/order/${order.number}?t=${order.token}`);
  }
  async function pay(order: Placed) {
    if (order.payment.mode === "demo") return finish(order);
    await loadRazorpay();
    const { keyId, gatewayOrderId, amount } = order.payment;
    await new Promise<void>((resolve, reject) => {
      new window.Razorpay!({
        key: keyId, order_id: gatewayOrderId, amount, currency: "INR", name: STORE, description: `Order ${order.number}`,
        prefill: { name: form.name, email: form.email, contact: form.phone }, theme: { color: "#9e7d4e" },
        handler: (proof: RazorpayProof) => finish(order, proof).then(resolve, reject),
        modal: { ondismiss: () => reject(new Error("The payment was not completed. Your pieces are held for 30 minutes, so you can pay again now.")) },
      }).open();
    });
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!quote || busy) return;
    setBusy(true); setErrors({}); setProblem("");
    try {
      let order = placed;
      if (!order) {
        const { email, ...address } = form;
        order = await api<Placed>("/orders", { body: { items: lines, promoCode: promo && !quote.promoError ? promo : undefined, email, address, giftBox, expectedTotal: quote.total } });
        setPlaced(order);
      }
      await pay(order);
    } catch (e) {
      setProblem(messageOf(e));
      if (e instanceof ApiError) {
        setErrors(e.fields);
        if (e.status === 409) retry();
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="py-24 text-center text-soft">Opening your order</p>;
  if (ready && !lines.length) return <div className="py-20 text-center"><h1 className="text-3xl">Your bag is empty</h1><Link href="/collections" className="btn mt-6">Browse the collection</Link></div>;
  if (!quote) return <div className="py-24 text-center"><p>{quoteError || "Loading checkout"}</p>{quoteError && <button className="btn btn-line mt-4" onClick={retry}>Try again</button>}</div>;

  const demo = quote.paymentMode === "demo";
  return (
    <form onSubmit={submit} noValidate className="gap-14 md:grid md:grid-cols-[1fr_400px] md:items-start">
      <fieldset disabled={busy || Boolean(placed)} className="min-w-0">
        <h1 className="hidden text-4xl md:block">Checkout</h1>
        <h2 className="mt-2 text-2xl md:mt-8">Contact</h2>
        <div className="mt-4"><Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => set("email", e.target.value)} error={errors.email} /></div>
        <h2 className="mt-9 text-2xl">Delivery address</h2>
        {saved.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {saved.map(({ id, ...a }) => <button type="button" key={id} className="chip" onClick={() => setForm((f) => ({ ...f, ...a }))}>{a.name}, {a.city}</button>)}
          </div>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2"><AddressFields form={form} set={set} errors={errors} prefix="address." /></div>
      </fieldset>
      <div className="mt-10 md:sticky md:top-[108px] md:mt-0">
        <Summary quote={quote}>
          <ul className="mt-5 space-y-3 border-t border-champagne pt-5">
            {quote.items.map((i) => (
              <li key={i.variantId} className="flex items-center gap-3 text-[.94rem]">
                <span className="relative h-14 w-14 flex-none overflow-hidden rounded-md"><Photo src={i.image} alt="" sizes="56px" /></span>
                <span className="flex-1 leading-snug">{i.name}<br /><span className="text-soft">{METALS[i.metal].short}, quantity {i.quantity}</span></span>
              </li>
            ))}
          </ul>
          {demo && <p className="mt-5 rounded-md border border-bronze p-3 text-sm"><strong>Test mode.</strong> Payments are not connected yet. This places a test order and takes no money.</p>}
          {quote.paymentMode === "none" && <p className="error mt-5">Payments are not set up yet, so orders cannot be placed.</p>}
          {problem && <p className="error mt-4" role="alert">{problem}</p>}
          <button className="btn mt-5 w-full" disabled={busy || quote.paymentMode === "none"}>
            {busy ? "Working on it" : demo ? "Place test order" : `Pay ${inr(quote.total)}`}
          </button>
          {!demo && <p className="mt-3 text-center text-sm text-soft">UPI, cards and net banking through Razorpay</p>}
        </Summary>
      </div>
    </form>
  );
}
