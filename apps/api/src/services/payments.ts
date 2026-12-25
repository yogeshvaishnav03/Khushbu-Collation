import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import type { Order } from "../generated/prisma/client";
import { config } from "../config";
import { db, HttpError } from "../lib";
import { markPaid } from "./orders";

export const paymentMode = () => (config.razorpay ? "razorpay" : config.demoPayments ? "demo" : "none");

/** Opens a payment for the order and returns what the browser needs to show it. */
export async function createGatewayOrder(order: Order) {
  if (!config.razorpay) return { mode: "demo" as const };
  const { keyId, keySecret } = config.razorpay;
  const reply = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
    body: JSON.stringify({ amount: order.total, currency: "INR", receipt: order.number }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!reply?.ok) {
    console.error("Razorpay order failed", reply?.status, await reply?.text().catch(() => ""));
    throw new HttpError(502, "The payment service did not respond. You have not been charged. Try again in a minute.");
  }
  const { id } = (await reply.json()) as { id: string };
  await db.order.update({ where: { id: order.id }, data: { gatewayOrderId: id } });
  return { mode: "razorpay" as const, keyId, gatewayOrderId: id, amount: order.total };
}

export function signatureMatches(payload: string | Buffer, signature: string, secret: string) {
  const expected = Buffer.from(createHmac("sha256", secret).update(payload).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export const payments = Router();

payments.post("/orders/:number/pay", async (req, res) => {
  const { token } = z.object({ token: z.string().max(100) }).parse(req.body);
  const order = await db.order.findUnique({ where: { number: String(req.params.number) } });
  if (!order || order.accessToken !== token) throw new HttpError(404, "We could not find that order.");

  if (order.paymentProvider === "demo") {
    if (!config.demoPayments) throw new HttpError(403, "Test payments are switched off.");
    await markPaid(order.id, "demo");
  } else {
    const proof = z.object({ razorpay_payment_id: z.string().max(100), razorpay_signature: z.string().max(200) }).parse(req.body);
    if (!config.razorpay || !signatureMatches(`${order.gatewayOrderId}|${proof.razorpay_payment_id}`, proof.razorpay_signature, config.razorpay.keySecret))
      throw new HttpError(400, "We could not confirm this payment. If you were charged, your order will update shortly.");
    await markPaid(order.id, proof.razorpay_payment_id);
  }
  res.json({ ok: true });
});

/** Mounted before the JSON parser, because the signature covers the exact bytes Razorpay sent. */
export const paymentWebhook = Router();
paymentWebhook.post("/webhooks/razorpay", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
  const secret = config.razorpay?.webhookSecret;
  if (!secret || !signatureMatches(req.body, String(req.headers["x-razorpay-signature"] ?? ""), secret)) throw new HttpError(400, "Bad signature.");
  const event = JSON.parse(req.body.toString("utf8"));
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const payment = event.payload?.payment?.entity;
    const order = payment?.order_id ? await db.order.findUnique({ where: { gatewayOrderId: payment.order_id } }) : null;
    if (order && payment.amount === order.total) await markPaid(order.id, payment.id);
  }
  res.json({ ok: true });
});
