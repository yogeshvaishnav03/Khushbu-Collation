import { Router } from "express";
import { z } from "zod";
import { checkPassword, db, endSession, hashPassword, HttpError, readSession, requireCustomer, startSession, type Portal } from "../lib";

export const users = Router();

export const email = z.email("Enter a valid email address.").trim().toLowerCase().max(200);
export const phone = z.string().trim().regex(/^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, "Enter a 10-digit Indian mobile number.");
export const addressSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name.").max(100),
  phone,
  line1: z.string().trim().min(4, "Enter the house number and street.").max(200),
  line2: z.string().trim().max(200).default(""),
  city: z.string().trim().min(2, "Enter the city.").max(100),
  state: z.string().trim().min(2, "Choose the state.").max(100),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code."),
});

const DUMMY_HASH = await hashPassword("no-such-account");
const credentials = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });

async function signIn(body: unknown, portal: Portal) {
  const input = credentials.parse(body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  // Always do the same work, so timing does not reveal which emails have accounts.
  const ok = await checkPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || (portal === "admin" && user.role === "CUSTOMER")) throw new HttpError(401, "That email and password do not match.");
  return user;
}

users.post("/auth/register", async (req, res) => {
  const input = z
    .object({ name: z.string().trim().min(2, "Enter your name.").max(100), email, password: z.string().min(8, "Use at least 8 characters.").max(200) })
    .parse(req.body);
  if (await db.user.findUnique({ where: { email: input.email } })) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  const user = await db.user.create({ data: { name: input.name, email: input.email, passwordHash: await hashPassword(input.password) } });
  startSession(res, "shop", user.id);
  res.status(201).json({ name: user.name });
});
users.post("/auth/login", async (req, res) => {
  const user = await signIn(req.body, "shop");
  startSession(res, "shop", user.id);
  res.json({ name: user.name });
});
users.post("/auth/logout", (_req, res) => {
  endSession(res, "shop");
  res.json({ ok: true });
});
users.get("/auth/me", async (req, res) => {
  const user = await readSession(req, "shop");
  res.json(user ? { name: user.name, email: user.email } : null);
});

users.post("/admin/login", async (req, res) => {
  const user = await signIn(req.body, "admin");
  startSession(res, "admin", user.id);
  res.json({ name: user.name, role: user.role });
});
users.post("/admin/logout", (_req, res) => {
  endSession(res, "admin");
  res.json({ ok: true });
});

// ---------- customer account ----------
users.get("/account", requireCustomer, async (_req, res) => {
  const account = await db.user.findUniqueOrThrow({
    where: { id: res.locals.user.id },
    select: {
      name: true, email: true, phone: true, points: true,
      addresses: true,
      orders: { orderBy: { createdAt: "desc" }, include: { items: true }, omit: { gatewayOrderId: true, gatewayPayment: true } },
      wishlist: { orderBy: { createdAt: "desc" }, select: { product: { select: { id: true, slug: true, name: true } } } },
      loyalty: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  res.json(account);
});
users.post("/account/addresses", requireCustomer, async (req, res) => {
  const userId = res.locals.user.id;
  if ((await db.address.count({ where: { userId } })) >= 10) throw new HttpError(400, "You can save up to 10 addresses. Remove one first.");
  res.status(201).json(await db.address.create({ data: { ...addressSchema.parse(req.body), userId } }));
});
users.delete("/account/addresses/:id", requireCustomer, async (req, res) => {
  await db.address.deleteMany({ where: { id: String(req.params.id), userId: res.locals.user.id } });
  res.json({ ok: true });
});
users.get("/wishlist", async (req, res) => {
  const user = await readSession(req, "shop");
  const rows = user ? await db.wishlistItem.findMany({ where: { userId: user.id } }) : [];
  res.json(rows.map((r) => r.productId));
});
users.put("/wishlist/:productId", requireCustomer, async (req, res) => {
  const key = { userId: res.locals.user.id as string, productId: String(req.params.productId) };
  if (!(await db.product.findUnique({ where: { id: key.productId } }))) throw new HttpError(404, "We could not find that piece.");
  await db.wishlistItem.upsert({ where: { userId_productId: key }, create: key, update: {} });
  res.json({ ok: true });
});
users.delete("/wishlist/:productId", requireCustomer, async (req, res) => {
  await db.wishlistItem.deleteMany({ where: { userId: res.locals.user.id, productId: String(req.params.productId) } });
  res.json({ ok: true });
});

users.post("/contact", async (req, res) => {
  const input = z
    .object({ name: z.string().trim().min(2, "Enter your name.").max(100), email, body: z.string().trim().min(10, "Write at least 10 characters.").max(3000) })
    .parse(req.body);
  await db.message.create({ data: input });
  res.status(201).json({ ok: true });
});
