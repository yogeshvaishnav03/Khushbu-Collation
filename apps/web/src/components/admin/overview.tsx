"use client";

import Link from "next/link";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, CATEGORIES, day, inr, messageOf, METALS, type Category, type Metal, type Order } from "@/lib/shop";
import { Badge } from "../order";
import { useStore } from "../store";
import { Photo } from "../ui";
import { card, Loading, Page, useAdmin, useMe } from "./shell";

type Overview = {
  days: number; revenue: number; paidOrders: number; awaitingPayment: number; toShip: number; lowStockCount: number; visits: number; conversion: number | null;
  lowStock: { id: string; sku: string; metal: Metal; stock: number; image: string; product: { name: string } }[];
  series: { day: string; revenue: number; orders: number }[]; categories: { category: Category; revenue: number }[];
  recent: Order[]; sampleOrders: number; unread: number; paymentMode: string; emailReady: boolean;
};
const short = (paise: number) => {
  const r = paise / 100;
  return r >= 100000 ? `₹${(r / 100000).toFixed(r >= 1000000 ? 0 : 1)}L` : r >= 1000 ? `₹${Math.round(r / 1000)}k` : `₹${r}`;
};
const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function Tip({ active, payload, label: at }: { active?: boolean; payload?: readonly { payload?: { revenue: number; orders: number } }[]; label?: string | number }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return <div className="rounded-md border border-champagne bg-cream px-3 py-2 text-sm shadow-md"><p>{label(String(at))}</p><p className="font-semibold">{inr(p.revenue)}</p><p>{p.orders} {p.orders === 1 ? "order" : "orders"}</p></div>;
}

export function OverviewView() {
  const [days, setDays] = useState(30);
  const { data, error, load } = useAdmin<Overview>(`/overview?days=${days}`);
  const { notify } = useStore();
  const me = useMe();
  if (!data) return <Loading error={error} />;
  const kpis = [
    { name: "Total revenue", value: inr(data.revenue), hint: `${data.paidOrders} paid ${data.paidOrders === 1 ? "order" : "orders"}`, href: "/admin/orders" },
    { name: "Pending orders", value: data.toShip + data.awaitingPayment, hint: `${data.toShip} to ship, ${data.awaitingPayment} waiting for payment`, href: "/admin/orders?status=PROCESSING" },
    { name: "Low stock alerts", value: data.lowStockCount, hint: "Pieces at or below their alert level", href: "/admin/inventory?low=1" },
    { name: "Conversion rate", value: data.conversion === null ? "No visits yet" : `${(data.conversion * 100).toFixed(1)}%`, hint: `${data.paidOrders} orders from ${data.visits.toLocaleString("en-IN")} daily visitors` },
  ];
  const removeSamples = () => {
    if (confirm(`Remove ${data.sampleOrders} sample orders and the sample visits? Real orders stay.`))
      api("/admin/sample-data", { method: "DELETE" }).then(() => { notify({ text: "Sample data removed" }); load(); }, (e) => notify({ text: messageOf(e) }));
  };
  return (
    <Page title="Overview" action={
      <div className="flex gap-2" role="group" aria-label="Period">{[7, 30, 90].map((d) => <button key={d} className="chip" aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}</div>
    }>
      <div className="space-y-3">
        {data.sampleOrders > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-bronze px-4 py-3">
            <p>These numbers include {data.sampleOrders} sample orders, so you can see how the panel works.</p>
            {me.role === "ADMIN" && <button className="btn btn-line btn-small" onClick={removeSamples}>Remove sample data</button>}
          </div>
        )}
        {data.paymentMode !== "razorpay" && <p className="rounded-lg border border-bronze px-4 py-3">Payments are in test mode. Add your Razorpay keys to the .env file before you open the shop.</p>}
        {!data.emailReady && <p className="rounded-lg border border-bronze px-4 py-3">Emails are not being sent yet. They are saved in the .data/outbox folder until you add SMTP settings to the .env file.</p>}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const inside = <><p className="text-sm font-medium text-soft">{k.name}</p><p className="mt-1 text-[1.75rem] leading-tight font-semibold">{k.value}</p><p className="mt-1 text-sm text-soft">{k.hint}</p></>;
          return k.href ? <Link key={k.name} href={k.href} className={`${card} hover:border-bronze`}>{inside}</Link> : <div key={k.name} className={card}>{inside}</div>;
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section className={card}>
          <h2 className="font-sans text-base font-semibold">Revenue by day</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <AreaChart data={data.series} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e7dfc6" />
                <XAxis dataKey="day" tickFormatter={label} tickLine={false} axisLine={{ stroke: "#d5c8b4" }} minTickGap={36} tick={{ fill: "#655c54", fontSize: 12 }} />
                <YAxis tickFormatter={short} tickLine={false} axisLine={false} width={52} tick={{ fill: "#655c54", fontSize: 12 }} />
                <Tooltip content={(p) => <Tip {...p} />} cursor={{ stroke: "#7a5e36" }} />
                <Area dataKey="revenue" type="linear" stroke="#9e7d4e" strokeWidth={2} fill="#b38f5c" fillOpacity={0.18} isAnimationActive={false} activeDot={{ r: 5, stroke: "#fffdfa", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <details className="mt-3 text-sm"><summary className="link">Show as a table</summary>
            <div className="mt-2 max-h-56 overflow-y-auto"><table className="w-full"><thead><tr><th className="py-1 text-left">Day</th><th className="py-1 text-right">Orders</th><th className="py-1 text-right">Revenue</th></tr></thead>
              <tbody>{data.series.filter((s) => s.orders).map((s) => <tr key={s.day} className="border-t border-taupe"><td className="py-1">{label(s.day)}</td><td className="py-1 text-right">{s.orders}</td><td className="py-1 text-right tabular-nums">{inr(s.revenue)}</td></tr>)}</tbody></table></div>
          </details>
        </section>
        <section className={card}>
          <h2 className="font-sans text-base font-semibold">Sales by category</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <BarChart layout="vertical" data={data.categories.map((c) => ({ name: CATEGORIES[c.category], revenue: c.revenue }))} margin={{ left: 0, right: 62 }}>
                <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={82} tickLine={false} axisLine={{ stroke: "#d5c8b4" }} tick={{ fill: "#1f1b18", fontSize: 13 }} />
                <Tooltip cursor={{ fill: "#f5efeb" }} formatter={(v) => [inr(Number(v)), "Sales"]} contentStyle={{ background: "#f8f4ee", borderColor: "#d5c8b4", borderRadius: 6 }} itemStyle={{ color: "#1f1b18" }} />
                <Bar dataKey="revenue" fill="#9e7d4e" barSize={22} radius={[0, 4, 4, 0]} isAnimationActive={false}><LabelList dataKey="revenue" position="right" formatter={(v) => short(Number(v))} fill="#1f1b18" fontSize={13} /></Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section className={card}>
          <div className="flex justify-between"><h2 className="font-sans text-base font-semibold">Latest orders</h2><Link href="/admin/orders" className="link text-sm">All orders</Link></div>
          <ul className="mt-2">{data.recent.map((o) => (
            <li key={o.id}><Link href={`/admin/orders?q=${o.number}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-taupe py-3 hover:bg-linen">
              <span><span className="font-semibold">{o.number}</span><br /><span className="text-sm text-soft">{o.name}, {day(o.createdAt)}</span></span>
              <span className="flex items-center gap-3"><Badge status={o.status} /><span className="w-24 text-right font-semibold tabular-nums">{inr(o.total)}</span></span>
            </Link></li>))}
            {!data.recent.length && <li className="py-6 text-soft">Orders will appear here as soon as someone buys.</li>}
          </ul>
        </section>
        <section className={card}>
          <div className="flex justify-between"><h2 className="font-sans text-base font-semibold">Running low</h2><Link href="/admin/inventory?low=1" className="link text-sm">Restock</Link></div>
          <ul className="mt-2">{data.lowStock.map((v) => (
            <li key={v.id} className="flex items-center gap-3 border-t border-taupe py-2.5">
              <span className="relative h-11 w-11 flex-none overflow-hidden rounded"><Photo src={v.image} alt="" sizes="44px" /></span>
              <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-semibold">{v.product.name}</span><span className="text-soft">{METALS[v.metal].short}, {v.sku}</span></span>
              <span className={`text-sm font-semibold ${v.stock ? "" : "text-ruby"}`}>{v.stock ? `${v.stock} left` : "Sold out"}</span>
            </li>))}
            {!data.lowStock.length && <li className="py-6 text-soft">Every piece is above its alert level.</li>}
          </ul>
        </section>
      </div>
    </Page>
  );
}
