"use client";

import { useState } from "react";
import { api, inr, messageOf } from "@/lib/shop";
import { useStore } from "../store";
import { Field } from "../ui";
import { card, Loading, Page, td, th, useAdmin } from "./shell";

type Promo = { code: string; type: "PERCENT" | "FIXED"; value: number; minSubtotal: number; active: boolean; expiresAt: string | null; used: number };
const indiaDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));

export function PromosView() {
  const { data, error, load } = useAdmin<Promo[]>("/promos");
  const [type, setType] = useState<Promo["type"]>("PERCENT");
  const [problem, setProblem] = useState("");
  const { notify } = useStore();
  if (!data) return <Loading error={error} />;
  const put = ({ code, used: _used, ...p }: Promo) =>
    api(`/admin/promos/${encodeURIComponent(code)}`, { method: "PUT", body: { ...p, expiresAt: p.expiresAt && indiaDate(p.expiresAt) } }).then(() => { notify({ text: `Saved ${code}` }); void load(); });
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const code = f.code.trim().toUpperCase();
    if (data!.some((p) => p.code === code)) return setProblem("That code already exists.");
    setProblem("");
    await put({ code, type, value: type === "PERCENT" ? Math.round(+f.value) : Math.round(+f.value * 100), minSubtotal: Math.round(+f.min * 100), active: true, expiresAt: f.expires ? `${f.expires}T12:00:00+05:30` : null, used: 0 }).then(() => form.reset(), (x) => setProblem(messageOf(x)));
  }
  return (
    <Page title="Promo codes">
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr] xl:items-start">
        <div className="overflow-x-auto rounded-lg border border-taupe bg-[#fffdfa]">
          <table className="w-full min-w-[560px]"><thead><tr>{["Code", "Discount", "Smallest bag", "Ends", "Used", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.code}><td className={`${td} font-semibold`}>{p.code}{!p.active && <span className="font-normal text-soft"> (off)</span>}</td><td className={td}>{p.type === "PERCENT" ? `${p.value}%` : inr(p.value)}</td><td className={td}>{p.minSubtotal ? inr(p.minSubtotal) : "Any"}</td><td className={td}>{p.expiresAt ? indiaDate(p.expiresAt) : "Never"}</td><td className={td}>{p.used}</td>
                <td className={td}><button className="btn btn-line btn-small" onClick={() => put({ ...p, active: !p.active }).catch((x) => notify({ text: messageOf(x) }))}>{p.active ? "Turn off" : "Turn on"}</button></td></tr>))}
            </tbody></table>
          {!data.length && <p className="p-8 text-center text-soft">No codes yet. Create the first one.</p>}
        </div>
        <form onSubmit={create} className={`${card} space-y-3`}>
          <h2 className="text-xl">New code</h2>
          <Field label="Code" name="code" required maxLength={20} autoComplete="off" className="input uppercase" />
          <div className="flex gap-2">{(["PERCENT", "FIXED"] as const).map((t) => <button type="button" key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t === "PERCENT" ? "Percent off" : "Rupees off"}</button>)}</div>
          <Field label={type === "PERCENT" ? "Percent" : "Rupees"} name="value" type="number" min={1} max={type === "PERCENT" ? 100 : undefined} required />
          <Field label="Smallest bag in rupees" name="min" type="number" min={0} defaultValue={0} required />
          <Field label="Last day (optional)" name="expires" type="date" />
          {problem && <p className="error" role="alert">{problem}</p>}
          <button className="btn w-full">Create code</button>
        </form>
      </div>
    </Page>
  );
}

type Message = { id: string; name: string; email: string; body: string; handled: boolean; createdAt: string };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export function MessagesView() {
  const { data, error, load } = useAdmin<Message[]>("/messages");
  const { notify } = useStore();
  if (!data) return <Loading error={error} />;
  return (
    <Page title="Messages">
      {!data.length && <p className="text-soft">Messages from the Contact page will appear here.</p>}
      <ul className="max-w-3xl space-y-3">{data.map((m) => (
        <li key={m.id} className={`${card} ${m.handled ? "opacity-65" : ""}`}>
          <div className="flex flex-wrap justify-between gap-2"><p><strong>{m.name}</strong> <a className="link" href={`mailto:${m.email}`}>{m.email}</a></p><p className="text-sm text-soft">{when(m.createdAt)}</p></div>
          <p className="mt-2 break-words whitespace-pre-wrap">{m.body}</p>
          <button className="btn btn-line btn-small mt-3" onClick={() => api(`/admin/messages/${m.id}`, { method: "PATCH", body: { handled: !m.handled } }).then(load, (x) => notify({ text: messageOf(x) }))}>{m.handled ? "Mark as open" : "Mark as done"}</button>
        </li>))}
      </ul>
    </Page>
  );
}

const ACTIONS: Record<string, string> = { "order.status": "Changed an order", "stock.updated": "Changed stock", "product.created": "Added a product", "product.updated": "Edited a product", "promo.saved": "Saved a promo code", "sample.removed": "Removed sample data", "payment.late": "Late payment" };
export function ActivityView() {
  const { data, error } = useAdmin<{ id: string; actor: string; action: string; detail: string; createdAt: string }[]>("/activity");
  if (!data) return <Loading error={error} />;
  return (
    <Page title="Activity log">
      {data.length ? (
        <div className="overflow-x-auto rounded-lg border border-taupe bg-[#fffdfa]"><table className="w-full min-w-[640px]"><thead><tr>{["When", "Who", "What", "Details"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{data.map((a) => <tr key={a.id}><td className={`${td} whitespace-nowrap`}>{when(a.createdAt)}</td><td className={td}>{a.actor}</td><td className={td}>{ACTIONS[a.action] ?? a.action}</td><td className={td}>{a.detail}</td></tr>)}</tbody></table></div>
      ) : <p className="text-soft">Changes made in this panel will be listed here.</p>}
    </Page>
  );
}
