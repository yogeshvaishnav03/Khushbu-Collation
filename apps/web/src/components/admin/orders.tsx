"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, day, inr, messageOf, METALS, STATUS, type Order, type OrderStatus } from "@/lib/shop";
import { Badge } from "../order";
import { useStore } from "../store";
import { Field, Icon, Photo, Sheet } from "../ui";
import { Loading, Page, td, th, useAdmin } from "./shell";

type Result = { total: number; pages: number; page: number; rows: Order[]; counts: Partial<Record<OrderStatus, number>> };

function Detail({ order, onSaved, onClose }: { order: Order; onSaved: (o: Order) => void; onClose: () => void }) {
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function move(status: OrderStatus) {
    if (status === "CANCELLED" && !confirm(`Cancel order ${order.number}? The pieces go back into stock.`)) return;
    setBusy(true); setError("");
    try {
      onSaved(await api<Order>(`/admin/orders/${order.id}`, { method: "PATCH", body: { status, courier, tracking } }));
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  }
  return (
    <div className="p-5 md:p-8">
      <div className="flex items-start justify-between"><div><h2 className="text-2xl">{order.number}</h2><p className="text-soft">{day(order.createdAt)}</p></div><button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div>
      <div className="mt-3 flex items-center gap-3"><Badge status={order.status} /><span className="text-sm">{order.paymentStatus === "PAID" ? "Paid" : order.paymentStatus === "UNPAID" ? "Not paid" : "Refund due"}{order.paymentProvider === "demo" && " (test payment)"}{order.isSample && " (sample order)"}</span></div>
      {order.paymentStatus === "REFUND_DUE" && <p className="error mt-3">Return {inr(order.total)} to the customer in your Razorpay dashboard.</p>}

      <ul className="mt-6 border-t border-taupe">{order.items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 border-b border-taupe py-3">
          <span className="relative h-14 w-14 flex-none overflow-hidden rounded"><Photo src={i.image} alt="" sizes="56px" /></span>
          <span className="flex-1 text-[.95rem]"><span className="font-semibold">{i.name}</span><br /><span className="text-soft">{METALS[i.metal].label}, {i.sku}, quantity {i.quantity}</span></span>
          <span className="tabular-nums">{inr(i.price * i.quantity)}</span>
        </li>))}
      </ul>
      <dl className="mt-4 space-y-1">
        {order.discount > 0 && <div className="flex justify-between"><dt>Promo {order.promoCode}</dt><dd>−{inr(order.discount)}</dd></div>}
        {order.shipping > 0 && <div className="flex justify-between"><dt>Delivery</dt><dd>{inr(order.shipping)}</dd></div>}
        <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{inr(order.total)}</dd></div>
      </dl>
      <h3 className="mt-7 text-xl">Customer</h3>
      <address className="mt-1 not-italic">{order.name}<br />{order.email}<br />{order.phone}<br />{order.line1}{order.line2 && `, ${order.line2}`}<br />{order.city}, {order.state} {order.pincode}</address>
      <p className="mt-2">{order.giftBox ? "Pack in the velvet gift box." : "No gift box."}</p>
      {order.tracking && <p className="mt-2">Shipped with {order.courier}, tracking {order.tracking}</p>}

      {order.status === "PROCESSING" && (
        <form className="mt-7 space-y-3 border-t border-champagne pt-5" onSubmit={(e) => { e.preventDefault(); void move("SHIPPED"); }}>
          <h3 className="text-xl">Ship this order</h3>
          <Field label="Courier" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="Delhivery" required />
          <Field label="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} required />
          <button className="btn w-full" disabled={busy}>Mark as shipped</button>
        </form>
      )}
      {order.status === "SHIPPED" && <button className="btn mt-7 w-full" disabled={busy} onClick={() => move("DELIVERED")}>Mark as delivered</button>}
      {["PENDING", "PROCESSING"].includes(order.status) && <button className="btn btn-line mt-3 w-full" disabled={busy} onClick={() => move("CANCELLED")}>Cancel order</button>}
      {error && <p className="error mt-3" role="alert">{error}</p>}
    </div>
  );
}

export function OrdersView() {
  const params = useSearchParams()!;
  const [q, setQ] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(q);
  const [status, setStatus] = useState<OrderStatus | "">((params.get("status") as OrderStatus) ?? "");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Order | null>(null);
  const { notify } = useStore();
  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, load } = useAdmin<Result>(`/orders?${new URLSearchParams({ q: search, ...(status && { status }), page: String(page) })}`);
  const all = Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);
  return (
    <Page title="Orders" action={<input type="search" className="input max-w-xs" placeholder="Order, customer or SKU" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} />}>
      <div className="no-bar mb-4 flex gap-2 overflow-x-auto py-1">
        <button className="chip" aria-pressed={!status} onClick={() => { setStatus(""); setPage(1); }}>All {data && all}</button>
        {(Object.keys(STATUS) as OrderStatus[]).map((s) => <button key={s} className="chip" aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>{STATUS[s]} {data?.counts[s] ?? ""}</button>)}
      </div>
      {error && <p className="error mb-3">{error}</p>}
      {!data ? <Loading error={error} /> : (
        <>
          <div className="overflow-x-auto rounded-lg border border-taupe bg-[#fffdfa]">
            <table className="w-full min-w-[760px]">
              <thead><tr>{["Order", "Customer", "Items", "Total", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{data.rows.map((o) => (
                <tr key={o.id} className="cursor-pointer hover:bg-linen" onClick={() => setOpen(o)}>
                  <td className={td}><button className="font-semibold underline decoration-gold underline-offset-4">{o.number}</button><br /><span className="text-sm text-soft">{day(o.createdAt)}</span></td>
                  <td className={td}>{o.name}<br /><span className="text-sm text-soft">{o.city}</span></td>
                  <td className={`${td} text-sm`}>{o.items.map((i) => <span key={i.id} className="block">{i.quantity > 1 && `${i.quantity} x `}{i.name}, {METALS[i.metal].short.toLowerCase()}</span>)}</td>
                  <td className={`${td} font-semibold tabular-nums`}>{inr(o.total)}</td>
                  <td className={td}><Badge status={o.status} />{o.paymentStatus === "REFUND_DUE" && <span className="block text-sm font-semibold text-ruby">Refund due</span>}</td>
                </tr>))}
              </tbody>
            </table>
            {!data.rows.length && <p className="p-8 text-center text-soft">No orders match. Try another status or search.</p>}
          </div>
          {data.pages > 1 && <div className="mt-4 flex items-center justify-center gap-4"><button className="btn btn-line btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {data.page} of {data.pages}</span><button className="btn btn-line btn-small" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button></div>}
        </>
      )}
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} side="right" label="Order details">
        {open && <Detail key={open.id + open.status} order={open} onClose={() => setOpen(null)} onSaved={(o) => { setOpen(o); void load(); notify({ text: `${o.number} is now ${STATUS[o.status].toLowerCase()}` }); }} />}
      </Sheet>
    </Page>
  );
}
