"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, day, inr, messageOf, METALS, STATUS, type Order, type OrderStatus } from "@/lib/shop";
import { Icon, Photo } from "./ui";

const BADGE: Record<OrderStatus, string> = {
  PENDING: "bg-[#f7e7b4] text-[#5c4300]", PROCESSING: "bg-[#dbe6fd] text-[#173f9c]", SHIPPED: "bg-[#eadcf3] text-[#5b2a78]",
  DELIVERED: "bg-[#d3eadf] text-[#0b4c36]", CANCELLED: "bg-[#f3d9de] text-[#7a1030]",
};
export const Badge = ({ status }: { status: OrderStatus }) => <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold whitespace-nowrap ${BADGE[status]}`}>{STATUS[status]}</span>;

const HEADLINE: Record<OrderStatus, string> = {
  PENDING: "Waiting for your payment", PROCESSING: "Thank you, your order is confirmed", SHIPPED: "Your order is on its way", DELIVERED: "Your order was delivered", CANCELLED: "This order was cancelled",
};

export function OrderView({ number, token }: { number: string; token: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Order>(`/orders/${encodeURIComponent(number)}?t=${encodeURIComponent(token)}`).then(setOrder, (e) => setError(messageOf(e)));
  }, [number, token]);
  if (error) return <div className="py-20 text-center"><h1 className="text-3xl">{error}</h1><p className="mt-3 text-soft">Use the link in your order email, or sign in to the account you ordered with.</p><Link href="/account" className="btn mt-6">Sign in</Link></div>;
  if (!order) return <p className="py-24 text-center text-soft">Loading your order</p>;

  const steps: [OrderStatus, string][] = [["PROCESSING", "Confirmed"], ["SHIPPED", "Shipped"], ["DELIVERED", "Delivered"]];
  const at = steps.findIndex(([s]) => s === order.status);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[2rem] md:text-5xl">{HEADLINE[order.status]}</h1>
      <p className="mt-3">Order <strong>{order.number}</strong>, placed on {day(order.createdAt)}.{order.status === "PROCESSING" && ` Updates will go to ${order.email}.`}</p>
      {order.paymentProvider === "demo" && <p className="mt-3 text-soft">This is a test order. No money was taken.</p>}
      {order.status !== "CANCELLED" && order.status !== "PENDING" && (
        <ol className="mt-8 grid grid-cols-3">
          {steps.map(([status, label], i) => (
            <li key={status} className="relative" aria-current={i === at ? "step" : undefined}>
              {i > 0 && <span className={`absolute top-[15px] right-full left-[calc(-100%+32px)] h-0.5 ${i <= at ? "bg-gold" : "bg-taupe"}`} />}
              <span className={`grid h-8 w-8 place-items-center rounded-full border-2 ${i <= at ? "border-gold bg-gold" : "border-champagne"}`}>{i <= at && <Icon name="check" size={16} />}</span>
              <span className={`mt-2 block ${i <= at ? "font-semibold" : "text-soft"}`}>{label}</span>
            </li>
          ))}
        </ol>
      )}
      {order.tracking && <p className="mt-6">Shipped with {order.courier}. Tracking number <strong>{order.tracking}</strong>.</p>}
      {order.paymentStatus === "REFUND_DUE" && <p className="mt-6">Your refund of {inr(order.total)} is being arranged.</p>}

      <ul className="mt-9 border-t border-taupe">
        {order.items.map((i) => (
          <li key={i.id} className="flex items-center gap-4 border-b border-taupe py-4">
            <span className="relative h-20 w-20 flex-none overflow-hidden rounded-md"><Photo src={i.image} alt="" sizes="80px" /></span>
            <span className="flex-1"><span className="font-semibold">{i.name}</span><br /><span className="text-sm text-soft">{METALS[i.metal].label}, quantity {i.quantity}</span></span>
            <span className="font-semibold tabular-nums">{inr(i.price * i.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl">Delivering to</h2>
          <address className="mt-2 not-italic">{order.name}<br />{order.line1}{order.line2 && <><br />{order.line2}</>}<br />{order.city}, {order.state} {order.pincode}<br />{order.phone}</address>
          {order.giftBox && <p className="mt-3 text-soft">Packed in a velvet gift box.</p>}
        </div>
        <dl className="space-y-2">
          {([["Subtotal", inr(order.subtotal)], ...(order.discount ? [[`Promo ${order.promoCode ?? ""}`, `−${inr(order.discount)}`]] : []), ["Delivery", order.shipping ? inr(order.shipping) : "Free"]] as string[][]).map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
          <div className="flex justify-between border-t border-champagne pt-3 text-lg font-bold"><dt>Total</dt><dd className="tabular-nums">{inr(order.total)}</dd></div>
        </dl>
      </div>
      <Link href="/collections" className="btn btn-line mt-10">Continue shopping</Link>
    </div>
  );
}
