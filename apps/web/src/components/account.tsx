"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, day, inr, messageOf, type Order } from "@/lib/shop";
import { AddressFields } from "./checkout";
import { Badge } from "./order";
import { useStore } from "./store";
import { Field } from "./ui";

type Address = { id: string; name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };
type Account = {
  name: string; email: string; points: number; addresses: Address[]; orders: Order[];
  wishlist: { product: { id: string; slug: string; name: string } }[]; loyalty: { id: string; points: number; reason: string; createdAt: string }[];
};
const BLANK = { name: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" };

function SignIn({ onDone }: { onDone: () => void }) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api(creating ? "/auth/register" : "/auth/login", { body: Object.fromEntries(new FormData(e.currentTarget)) });
      onDone();
    } catch (x) {
      setError(x instanceof ApiError ? x : new ApiError(messageOf(x), 0));
    } finally {
      setBusy(false);
    }
  }
  const fields = error?.fields ?? {};
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-[2rem] md:text-4xl">{creating ? "Create your account" : "Sign in"}</h1>
      <p className="mt-2 text-soft">Track orders, save pieces and collect Privé points.</p>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        {creating && <Field label="Name" name="name" autoComplete="name" error={fields.name} />}
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <Field label={creating ? "Password (8 characters or more)" : "Password"} name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} error={fields.password} />
        {error && !Object.keys(fields).length && <p className="error" role="alert">{error.message}</p>}
        <button className="btn w-full" disabled={busy}>{creating ? "Create account" : "Sign in"}</button>
      </form>
      <p className="mt-6 text-center">{creating ? "Already have an account?" : "New here?"} <button className="link" onClick={() => { setCreating(!creating); setError(null); }}>{creating ? "Sign in" : "Create an account"}</button></p>
    </div>
  );
}

function Addresses({ list, reload }: { list: Address[]; reload: () => void }) {
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { notify } = useStore();
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/account/addresses", { body: form });
      setForm(null); setErrors({}); reload();
    } catch (x) {
      if (x instanceof ApiError) setErrors(x.fields);
      notify({ text: messageOf(x) });
    }
  };
  return (
    <section>
      <h2 className="text-2xl">Addresses</h2>
      <ul className="mt-3">
        {list.map((a) => (
          <li key={a.id} className="flex justify-between gap-4 border-b border-taupe py-3">
            <span>{a.name}<br /><span className="text-soft">{a.line1}, {a.city} {a.pincode}</span></span>
            <button className="link text-sm" onClick={() => api(`/account/addresses/${a.id}`, { method: "DELETE" }).then(reload, (x) => notify({ text: messageOf(x) }))}>Remove</button>
          </li>
        ))}
      </ul>
      {form ? (
        <form onSubmit={save} noValidate className="mt-5 grid gap-4 md:grid-cols-2">
          <AddressFields form={form} set={(k, v) => setForm({ ...form, [k]: v })} errors={errors} />
          <div className="flex gap-3 md:col-span-2"><button className="btn">Save address</button><button type="button" className="btn btn-line" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      ) : <button className="btn btn-line btn-small mt-4" onClick={() => setForm(BLANK)}>Add an address</button>}
    </section>
  );
}

export function AccountView() {
  const [account, setAccount] = useState<Account | null | undefined>();
  const [error, setError] = useState("");
  const { refreshWishlist, toggleWish, wishlist } = useStore();
  const load = useCallback(() => {
    api<Account>("/account").then((a) => (setAccount(a), setError("")), (e) => (e instanceof ApiError && e.status === 401 ? setAccount(null) : setError(messageOf(e))));
  }, []);
  useEffect(load, [load]);
  if (error) return <div className="py-20 text-center"><p>{error}</p><button className="btn btn-line mt-4" onClick={load}>Try again</button></div>;
  if (account === undefined) return <p className="py-24 text-center text-soft">Loading your account</p>;
  if (account === null) return <SignIn onDone={() => { load(); refreshWishlist(); }} />;
  const wishes = account.wishlist.filter((w) => wishlist.includes(w.product.id));
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-[2rem] md:text-5xl">Hello, {account.name.split(" ")[0]}</h1><p className="mt-1 text-soft">{account.email}</p></div>
        <button className="btn btn-line btn-small" onClick={() => api("/auth/logout", { method: "POST" }).then(() => { setAccount(null); refreshWishlist(); }, (e) => setError(messageOf(e)))}>Sign out</button>
      </div>
      <div className="mt-10 grid gap-12 md:grid-cols-[1.5fr_1fr] md:gap-16">
        <section>
          <h2 className="text-2xl">Orders</h2>
          {!account.orders.length && <p className="mt-3 text-soft">You have no orders yet. <Link href="/collections" className="link text-ink">Browse the collection</Link></p>}
          <ul className="mt-3">
            {account.orders.map((o) => (
              <li key={o.id} className="border-b border-taupe">
                <Link href={`/order/${o.number}?t=${o.accessToken}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 hover:bg-linen">
                  <span><span className="font-semibold">{o.items.map((i) => i.name).join(", ")}</span><br /><span className="text-sm text-soft">{o.number}, {day(o.createdAt)}</span></span>
                  <span className="flex items-center gap-4"><Badge status={o.status} /><span className="font-semibold">{inr(o.total)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-12">
          <section className="rounded-lg bg-velvet p-6 text-[#eadfce]">
            <h2 className="text-2xl">Privé points</h2>
            <p className="mt-2 font-display text-5xl text-[#d9bd8c]">{account.points.toLocaleString("en-IN")}</p>
            <p className="mt-2">You earn 1 point for every ₹100 you spend.</p>
            {account.loyalty.length > 0 && <ul className="mt-4 border-t border-[#d9bd8c]/30 pt-3 text-sm">{account.loyalty.slice(0, 5).map((l) => <li key={l.id} className="flex justify-between py-1"><span>{l.reason}</span><span>{l.points > 0 ? "+" : ""}{l.points}</span></li>)}</ul>}
          </section>
          <section>
            <h2 className="text-2xl">Wishlist</h2>
            {!wishes.length && <p className="mt-3 text-soft">Tap the heart on any piece to save it here.</p>}
            <ul className="mt-3">{wishes.map(({ product: p }) => <li key={p.id} className="flex justify-between gap-4 border-b border-taupe py-3"><Link href={`/product/${p.slug}`} className="font-semibold hover:underline">{p.name}</Link><button className="link text-sm" onClick={() => toggleWish(p.id, p.name)}>Remove</button></li>)}</ul>
          </section>
          <Addresses list={account.addresses} reload={load} />
        </div>
      </div>
    </>
  );
}
