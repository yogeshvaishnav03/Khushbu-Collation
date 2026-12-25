import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import express, { Router } from "express";
import sharp from "sharp";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { config } from "../config";
import { audit, bus, db, HttpError, indiaDay, requireRole } from "../lib";
import { cancelOrder } from "./orders";
import { paymentMode } from "./payments";

export const admin = Router();
const staff = requireRole("STAFF", "ADMIN");
const owner = requireRole("ADMIN");
admin.use(staff);

const DAY = 86_400_000;
const PAID = { paymentStatus: "PAID" } satisfies Prisma.OrderWhereInput;

admin.get("/me", (_req, res) => {
  res.json(res.locals.user);
});

admin.get("/overview", async (req, res) => {
  const days = z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).catch(30).parse(req.query.days);
  const dayKeys = Array.from({ length: days }, (_, i) => indiaDay(new Date(Date.now() - (days - 1 - i) * DAY)));
  // Midnight in India at the start of the first day.
  const from = new Date(`${dayKeys[0]}T00:00:00+05:30`);
  const [paid, awaitingPayment, toShip, variants, visits, recent, sampleOrders, unread] = await Promise.all([
    db.order.findMany({ where: { ...PAID, createdAt: { gte: from } }, include: { items: true } }),
    db.order.count({ where: { status: "PENDING" } }),
    db.order.count({ where: { status: "PROCESSING" } }),
    db.variant.findMany({ where: { product: { active: true } }, include: { product: { select: { name: true } } }, orderBy: { stock: "asc" } }),
    db.visit.count({ where: { day: { gte: dayKeys[0] } } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { items: true } }),
    db.order.count({ where: { isSample: true } }),
    db.message.count({ where: { handled: false } }),
  ]);
  const series = new Map(dayKeys.map((day) => [day, { day, revenue: 0, orders: 0 }]));
  const categories: Record<string, number> = { NECKLACES: 0, EARRINGS: 0, RINGS: 0, BRACELETS: 0 };
  for (const o of paid) {
    const point = series.get(indiaDay(o.createdAt));
    if (point) { point.revenue += o.total; point.orders += 1; }
    for (const i of o.items) categories[i.category] += i.price * i.quantity;
  }
  const low = variants.filter((v) => v.stock <= v.lowStockAt);
  res.json({
    days,
    revenue: paid.reduce((s, o) => s + o.total, 0),
    paidOrders: paid.length,
    awaitingPayment, toShip,
    lowStockCount: low.length,
    lowStock: low.slice(0, 6),
    visits,
    conversion: visits ? paid.length / visits : null,
    series: [...series.values()],
    categories: Object.entries(categories).map(([category, revenue]) => ({ category, revenue })),
    recent, sampleOrders, unread, paymentMode: paymentMode(), emailReady: Boolean(config.smtp),
  });
});

// ---------- orders ----------
const statusEnum = z.enum(["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]);
admin.get("/orders", async (req, res) => {
  const { q, status, page } = z
    .object({ q: z.string().trim().max(100).default(""), status: statusEnum.optional().catch(undefined), page: z.coerce.number().int().min(1).catch(1) })
    .parse(req.query);
  const contains = { contains: q, mode: "insensitive" as const };
  const where: Prisma.OrderWhereInput = {
    ...(status && { status }),
    ...(q && { OR: [{ number: contains }, { name: contains }, { email: contains }, { phone: contains }, { items: { some: { OR: [{ name: contains }, { sku: contains }] } } }] }),
  };
  const size = 20;
  const [total, rows, counts] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, include: { items: true }, omit: { accessToken: true } }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  res.json({ total, pages: Math.max(1, Math.ceil(total / size)), page, rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
});

const NEXT: Record<string, string[]> = { PENDING: ["CANCELLED"], PROCESSING: ["SHIPPED", "CANCELLED"], SHIPPED: ["DELIVERED"], DELIVERED: [], CANCELLED: [] };
admin.patch("/orders/:id", async (req, res) => {
  const id = String(req.params.id);
  const input = z.object({ status: statusEnum, courier: z.string().trim().max(80).default(""), tracking: z.string().trim().max(80).default("") }).parse(req.body);
  const before = await db.order.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, "We could not find that order.");
  if (!NEXT[before.status].includes(input.status)) throw new HttpError(409, `An order that is ${before.status.toLowerCase()} cannot be changed to ${input.status.toLowerCase()}.`);
  if (input.status === "CANCELLED") {
    if (!(await cancelOrder(id))) throw new HttpError(409, "This order changed while you were looking at it. Refresh and try again.");
  } else {
    if (input.status === "SHIPPED" && (!input.courier || !input.tracking)) throw new HttpError(400, "Enter the courier and tracking number.");
    const moved = await db.order.updateMany({
      where: { id, status: before.status },
      data: { status: input.status, ...(input.status === "SHIPPED" && { courier: input.courier, tracking: input.tracking }) },
    });
    if (!moved.count) throw new HttpError(409, "This order changed while you were looking at it. Refresh and try again.");
  }
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
  await audit(res.locals.user.email, "order.status", `${order.number}: ${before.status.toLowerCase()} to ${order.status.toLowerCase()}`);
  bus.emit("order.updated", order);
  res.json(order);
});

// ---------- inventory ----------
admin.get("/inventory", async (_req, res) => {
  res.json(await db.variant.findMany({ include: { product: { select: { id: true, name: true, category: true, active: true } } }, orderBy: [{ product: { sort: "asc" } }, { metal: "asc" }] }));
});
admin.patch("/inventory/:id", async (req, res) => {
  const input = z.object({ stock: z.number().int().min(0).max(100000), lowStockAt: z.number().int().min(0).max(1000), expectedStock: z.number().int() }).parse(req.body);
  const id = String(req.params.id);
  // Refuse to overwrite a sale that happened while the page was open.
  const saved = await db.variant.updateMany({ where: { id, stock: input.expectedStock }, data: { stock: input.stock, lowStockAt: input.lowStockAt } });
  if (!saved.count) throw new HttpError(409, "The stock changed while you were editing. The latest number is now shown.");
  const v = await db.variant.findUniqueOrThrow({ where: { id } });
  await audit(res.locals.user.email, "stock.updated", `${v.sku}: ${input.expectedStock} to ${v.stock}, alert at ${v.lowStockAt}`);
  bus.emit("stock.updated");
  res.json(v);
});

// ---------- products ----------
const metal = z.enum(["YELLOW_GOLD", "ROSE_GOLD", "SILVER"]);
const image = z.string().max(300).regex(/^\/(images|api\/media)\/[\w./-]+$/, "Upload an image.").refine((s) => !s.includes(".."));
const productSchema = z.object({
  name: z.string().trim().min(3, "Enter a name.").max(120),
  category: z.enum(["NECKLACES", "EARRINGS", "RINGS", "BRACELETS"]),
  stones: z.array(z.enum(["DIAMOND", "RUBY", "EMERALD", "SAPPHIRE", "CANARY"])).min(1, "Choose at least one stone colour."),
  note: z.string().trim().max(120),
  description: z.string().trim().min(10, "Write a short description.").max(3000),
  details: z.array(z.string().trim().min(1).max(200)).max(12),
  images: z.array(image).max(8),
  featured: z.boolean(), isNew: z.boolean(), active: z.boolean(),
  sort: z.number().int().min(0).max(100000),
  variants: z
    .array(z.object({
      metal,
      sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,40}$/, "Use letters, numbers and dashes in SKU codes."),
      price: z.number().int().min(100, "Enter a price.").max(1_000_000_000),
      stock: z.number().int().min(0).max(100000),
      image,
    }))
    .min(1, "Add at least one metal tone.")
    .refine((v) => new Set(v.map((x) => x.metal)).size === v.length, "Each metal tone can appear once."),
});
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "piece";

admin.get("/products", async (_req, res) => {
  res.json(await db.product.findMany({ include: { variants: { orderBy: { metal: "asc" } } }, orderBy: { sort: "asc" } }));
});
admin.post("/products", owner, async (req, res) => {
  const { variants, ...data } = productSchema.parse(req.body);
  let slug = slugify(data.name);
  if (await db.product.findUnique({ where: { slug } })) slug += `-${randomBytes(2).toString("hex")}`;
  const product = await db.product.create({ data: { ...data, slug, variants: { create: variants } }, include: { variants: true } });
  await audit(res.locals.user.email, "product.created", product.name);
  bus.emit("catalog.updated");
  res.status(201).json(product);
});
admin.put("/products/:id", owner, async (req, res) => {
  const id = String(req.params.id);
  const { variants, ...data } = productSchema.parse(req.body);
  const product = await db.$transaction(async (tx) => {
    if (!(await tx.product.findUnique({ where: { id } }))) throw new HttpError(404, "We could not find that product.");
    await tx.variant.deleteMany({ where: { productId: id, metal: { notIn: variants.map((v) => v.metal) } } });
    for (const { stock, ...v } of variants)
      // Stock of an existing variant is edited on the Inventory page only, so a product edit never undoes a sale.
      await tx.variant.upsert({ where: { productId_metal: { productId: id, metal: v.metal } }, create: { ...v, stock, productId: id }, update: v });
    return tx.product.update({ where: { id }, data, include: { variants: true } });
  });
  await audit(res.locals.user.email, "product.updated", product.name);
  bus.emit("catalog.updated");
  res.json(product);
});

admin.post("/images", owner, express.raw({ type: "image/*", limit: "15mb" }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, "Choose an image file.");
  const name = `${randomBytes(12).toString("hex")}.webp`;
  await mkdir(config.uploadsDir, { recursive: true });
  try {
    await sharp(req.body, { limitInputPixels: 80_000_000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toFile(path.join(config.uploadsDir, name));
  } catch {
    throw new HttpError(400, "That file could not be read as an image. Use JPG, PNG or WebP.");
  }
  res.status(201).json({ url: `/api/media/${name}` });
});

// ---------- promo codes ----------
admin.get("/promos", async (_req, res) => {
  res.json(await db.promoCode.findMany({ orderBy: { code: "asc" } }));
});
admin.put("/promos/:code", owner, async (req, res) => {
  const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers.").parse(req.params.code);
  const input = z
    .object({ type: z.enum(["PERCENT", "FIXED"]), value: z.number().int().min(1), minSubtotal: z.number().int().min(0), active: z.boolean(), expiresAt: z.iso.date().nullable() })
    .refine((p) => p.type !== "PERCENT" || p.value <= 100, "A percentage cannot be more than 100.")
    .parse(req.body);
  const data = { ...input, expiresAt: input.expiresAt ? new Date(`${input.expiresAt}T23:59:59+05:30`) : null };
  const promo = await db.promoCode.upsert({ where: { code }, create: { code, ...data }, update: data });
  await audit(res.locals.user.email, "promo.saved", `${code} (${promo.active ? "active" : "off"})`);
  res.json(promo);
});

// ---------- messages, activity, sample data ----------
admin.get("/messages", async (_req, res) => {
  res.json(await db.message.findMany({ orderBy: { createdAt: "desc" }, take: 200 }));
});
admin.patch("/messages/:id", async (req, res) => {
  const { handled } = z.object({ handled: z.boolean() }).parse(req.body);
  res.json(await db.message.update({ where: { id: String(req.params.id) }, data: { handled } }));
});
admin.get("/activity", owner, async (_req, res) => {
  res.json(await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 }));
});
admin.delete("/sample-data", owner, async (_req, res) => {
  const [removed] = await db.$transaction([db.order.deleteMany({ where: { isSample: true } }), db.visit.deleteMany({ where: { sample: true } })]);
  await audit(res.locals.user.email, "sample.removed", `${removed.count} sample orders`);
  res.json({ removed: removed.count });
});
