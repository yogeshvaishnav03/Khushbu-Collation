import { randomBytes, randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { Prisma, PromoCode } from "../generated/prisma/client";
import { config, PAISE_PER_POINT, RESERVATION_MINUTES } from "../config";
import { bus, db, HttpError, indiaDay, readSession, rupees, type FullOrder } from "../lib";
import { addressSchema, email } from "./users";
import { createGatewayOrder, paymentMode } from "./payments";

export const orders = Router();

const linesSchema = z
  .array(z.object({ variantId: z.string().max(60), quantity: z.number().int().min(1).max(20) }))
  .min(1, "Your bag is empty.")
  .max(50)
  .refine((lines) => new Set(lines.map((l) => l.variantId)).size === lines.length, "Each piece should appear once in the bag.");
const promoSchema = z.string().trim().toUpperCase().max(40).optional();

function promoDiscount(promo: PromoCode | null, subtotal: number) {
  if (!promo || !promo.active || (promo.expiresAt && promo.expiresAt < new Date())) return { discount: 0, error: "This code is not valid." };
  if (subtotal < promo.minSubtotal) return { discount: 0, error: `This code needs a bag of ${rupees(promo.minSubtotal)} or more.` };
  const raw = promo.type === "PERCENT" ? Math.round((subtotal * promo.value) / 100) : promo.value;
  return { discount: Math.min(raw, subtotal), error: null };
}

/** Prices always come from the database. The browser only sends which pieces and how many. */
async function price(lines: z.infer<typeof linesSchema>, promoCode?: string) {
  const variants = await db.variant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, include: { product: true } });
  const items = lines.flatMap((line) => {
    const v = variants.find((x) => x.id === line.variantId);
    if (!v || !v.product.active) return [];
    return [{ ...line, variant: v }];
  });
  const subtotal = items.reduce((sum, i) => sum + i.variant.price * i.quantity, 0);
  const promo = promoCode ? promoDiscount(await db.promoCode.findUnique({ where: { code: promoCode } }), subtotal) : { discount: 0, error: null };
  const shipping = config.shippingFee;
  return { items, subtotal, discount: promo.discount, promoError: promo.error, shipping, total: subtotal - promo.discount + shipping };
}

orders.post("/bag/quote", async (req, res) => {
  const input = z.object({ items: linesSchema, promoCode: promoSchema }).parse(req.body);
  const q = await price(input.items, input.promoCode || undefined);
  res.json({
    items: q.items.map(({ variant: v, quantity }) => ({
      variantId: v.id, quantity, stock: v.stock, price: v.price, metal: v.metal, image: v.image, name: v.product.name, slug: v.product.slug,
    })),
    subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, total: q.total, promoError: q.promoError, paymentMode: paymentMode(),
  });
});

orders.post("/orders", async (req, res) => {
  const input = z
    .object({ items: linesSchema, promoCode: promoSchema, email, address: addressSchema, giftBox: z.boolean(), expectedTotal: z.number().int() })
    .parse(req.body);
  if (paymentMode() === "none") throw new HttpError(503, "Payments are not set up yet, so orders cannot be placed.");
  const user = await readSession(req, "shop");
  const q = await price(input.items, input.promoCode || undefined);
  if (q.items.length !== input.items.length) throw new HttpError(409, "A piece in your bag is no longer available. Review your bag and try again.");
  if (q.promoError) throw new HttpError(400, q.promoError);
  if (q.total !== input.expectedTotal) throw new HttpError(409, "A price changed since you opened checkout. Review the new total and try again.");

  const order = await db.$transaction(async (tx) => {
    // Sorted so that two shoppers buying the same pieces cannot deadlock each other.
    for (const i of [...q.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const taken = await tx.variant.updateMany({ where: { id: i.variantId, stock: { gte: i.quantity } }, data: { stock: { decrement: i.quantity } } });
      if (!taken.count) throw new HttpError(409, `${i.variant.product.name} does not have ${i.quantity} left in this metal tone. Update your bag and try again.`);
    }
    return tx.order.create({
      data: {
        number: `KC-${indiaDay().slice(2).replaceAll("-", "")}-${randomInt(100000, 999999)}`,
        accessToken: randomBytes(24).toString("base64url"),
        userId: user?.id,
        email: input.email,
        ...input.address,
        giftBox: input.giftBox,
        subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, total: q.total,
        promoCode: input.promoCode || null,
        paymentProvider: paymentMode(),
        items: {
          create: q.items.map(({ variant: v, quantity }) => ({
            variantId: v.id, name: v.product.name, sku: v.sku, metal: v.metal, category: v.product.category, image: v.image, price: v.price, quantity,
          })),
        },
      },
    });
  });
  bus.emit("stock.updated");

  try {
    const payment = await createGatewayOrder(order);
    res.status(201).json({ number: order.number, token: order.accessToken, payment });
  } catch (error) {
    await cancelOrder(order.id);
    throw error;
  }
});

orders.get("/orders/:number", async (req, res) => {
  const order = await db.order.findUnique({
    where: { number: String(req.params.number) },
    include: { items: true },
    omit: { gatewayOrderId: true, gatewayPayment: true },
  });
  const user = await readSession(req, "shop");
  const allowed = order && (order.accessToken === req.query.t || (user && order.userId === user.id));
  if (!allowed) throw new HttpError(404, "We could not find that order.");
  res.json(order);
});

/** Records a confirmed payment. Safe to call twice: the browser and the webhook both report the same payment. */
export async function markPaid(orderId: string, gatewayPayment: string): Promise<FullOrder> {
  const { order, isNew } = await db.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING", paymentStatus: "UNPAID" },
      data: { status: "PROCESSING", paymentStatus: "PAID", gatewayPayment, paidAt: new Date() },
    });
    if (!claimed.count) {
      // Paid after the reservation ran out: keep the money visible to the admin as a refund to make.
      const late = await tx.order.updateMany({
        where: { id: orderId, status: "CANCELLED", paymentStatus: "UNPAID" },
        data: { paymentStatus: "REFUND_DUE", gatewayPayment, paidAt: new Date() },
      });
      if (late.count) await tx.auditLog.create({ data: { actor: "system", action: "payment.late", detail: `Order ${orderId} was paid after it expired. Refund it in the payment gateway.` } });
      return { order: await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } }), isNew: false };
    }
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    if (order.promoCode) await tx.promoCode.updateMany({ where: { code: order.promoCode }, data: { used: { increment: 1 } } });
    const points = Math.floor(order.total / PAISE_PER_POINT);
    if (order.userId && points) {
      await tx.user.update({ where: { id: order.userId }, data: { points: { increment: points } } });
      await tx.loyaltyEntry.create({ data: { userId: order.userId, orderId, points, reason: `Order ${order.number}` } });
    }
    return { order, isNew: true };
  });
  if (isNew) bus.emit("order.created", order);
  return order;
}

/** Cancels an unshipped order, returns its stock and takes back any points. */
export async function cancelOrder(orderId: string, onlyUnpaid = false) {
  const done = await db.$transaction(async (tx) => {
    const before = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, loyalty: true } });
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: onlyUnpaid ? "PENDING" : { in: ["PENDING", "PROCESSING"] }, paymentStatus: before.paymentStatus },
      data: { status: "CANCELLED", ...(before.paymentStatus === "PAID" ? { paymentStatus: "REFUND_DUE" as const } : {}) },
    });
    if (!claimed.count) return false;
    if (!before.isSample) await restock(tx, before.items);
    const earned = before.loyalty.reduce((s, l) => s + l.points, 0);
    if (before.userId && earned) {
      await tx.user.update({ where: { id: before.userId }, data: { points: { decrement: earned } } });
      await tx.loyaltyEntry.create({ data: { userId: before.userId, orderId, points: -earned, reason: `Order ${before.number} cancelled` } });
    }
    return true;
  });
  if (done) bus.emit("stock.updated");
  return done;
}
async function restock(tx: Prisma.TransactionClient, items: FullOrder["items"]) {
  for (const i of [...items].sort((a, b) => (a.variantId ?? "").localeCompare(b.variantId ?? "")))
    if (i.variantId) await tx.variant.updateMany({ where: { id: i.variantId }, data: { stock: { increment: i.quantity } } });
}

export async function releaseExpired(now = Date.now()) {
  const stale = await db.order.findMany({
    where: { status: "PENDING", paymentStatus: "UNPAID", isSample: false, createdAt: { lt: new Date(now - RESERVATION_MINUTES * 60_000) } },
    select: { id: true },
  });
  for (const o of stale) await cancelOrder(o.id, true);
  return stale.length;
}
