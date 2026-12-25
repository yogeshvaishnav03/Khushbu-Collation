/** Runs against the database in .env, inside its own throw-away schema objects: every record it makes is removed at the end. */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

process.env.DEMO_PAYMENTS = "true";
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";
process.env.SMTP_HOST = "";
process.env.WEB_INTERNAL_URL = "http://127.0.0.1:9"; // do not touch a running shop

const { app } = await import("../src/app");
const { config } = await import("../src/config");
const { db, hashPassword } = await import("../src/lib");
const { cancelOrder, markPaid, releaseExpired } = await import("../src/services/orders");
const { signatureMatches } = await import("../src/services/payments");

const tag = randomUUID().slice(0, 8);
const mail = (who: string) => `${who}-${tag}@example.com`;
const PASSWORD = `pw-${randomUUID()}`;
let base = "";
let server: ReturnType<typeof app.listen>;
let variantId = "";
let productId = "";
const address = { name: "Test Buyer", phone: "9876543210", line1: "1 Test Street", line2: "", city: "Mumbai", state: "Maharashtra", pincode: "400001" };

async function call(path: string, options: { body?: unknown; method?: string; cookie?: string; origin?: string } = {}) {
  const r = await fetch(`${base}/api${path}`, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(options.cookie && { cookie: options.cookie }), ...(options.origin && { origin: options.origin }) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return { status: r.status, data: await r.json(), cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), raw: r.headers.getSetCookie().join() };
}
const stock = async () => (await db.variant.findUniqueOrThrow({ where: { id: variantId } })).stock;
const setStock = (n: number) => db.variant.update({ where: { id: variantId }, data: { stock: n } });
const order = (quantity: number, extra: object = {}, cookie?: string) =>
  call("/orders", { cookie, body: { items: [{ variantId, quantity }], email: mail("buyer"), address, giftBox: true, expectedTotal: quantity * 1_000_000, ...extra } });

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const p = await db.product.create({
    data: { slug: `test-${tag}`, name: `Test ring ${tag}`, category: "RINGS", stones: ["RUBY"], note: "", description: "Test only", details: [], images: [], variants: { create: { sku: `TEST-${tag}`.toUpperCase(), metal: "SILVER", price: 1_000_000, stock: 5 } } },
    include: { variants: true },
  });
  productId = p.id;
  variantId = p.variants[0].id;
  await db.promoCode.create({ data: { code: `T${tag}`.toUpperCase(), type: "PERCENT", value: 10, minSubtotal: 1_500_000 } });
  for (const role of ["ADMIN", "STAFF"] as const) await db.user.create({ data: { email: mail(role.toLowerCase()), name: role, role, passwordHash: await hashPassword(PASSWORD) } });
});
after(async () => {
  await db.order.deleteMany({ where: { email: mail("buyer") } });
  await db.product.delete({ where: { id: productId } });
  await db.promoCode.deleteMany({ where: { code: `T${tag}`.toUpperCase() } });
  await db.auditLog.deleteMany({ where: { actor: { contains: tag } } });
  await db.user.deleteMany({ where: { email: { contains: tag } } });
  server.close();
  await db.$disconnect();
});

test("prices and discounts come from the server", async () => {
  const code = `T${tag}`.toUpperCase();
  const small = await call("/bag/quote", { body: { items: [{ variantId, quantity: 1 }], promoCode: code } });
  assert.equal(small.data.discount, 0);
  assert.match(small.data.promoError, /15,000/);
  const big = await call("/bag/quote", { body: { items: [{ variantId, quantity: 2 }], promoCode: code } });
  assert.deepEqual([big.data.subtotal, big.data.discount, big.data.total], [2_000_000, 200_000, 1_800_000]);
  assert.equal((await order(1, { expectedTotal: 1 })).status, 409);
});

test("an order takes stock once, and paying twice counts once", async () => {
  await setStock(5);
  const o = await order(2);
  assert.equal(o.status, 201);
  assert.equal(await stock(), 3);
  assert.equal((await call(`/orders/${o.data.number}/pay`, { body: { token: "wrong" } })).status, 404);
  assert.equal((await call(`/orders/${o.data.number}`)).status, 404, "order pages need the private token");
  await Promise.all([1, 2, 3].map(() => call(`/orders/${o.data.number}/pay`, { body: { token: o.data.token } })));
  const seen = await call(`/orders/${o.data.number}?t=${o.data.token}`);
  assert.equal(seen.data.status, "PROCESSING");
  assert.equal(seen.data.gatewayPayment, undefined);
  assert.equal(await stock(), 3);
});

test("the last piece cannot be sold twice", async () => {
  await setStock(1);
  const results = await Promise.all(Array.from({ length: 6 }, () => order(1)));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(await stock(), 0);
});

test("unpaid orders release their stock, and a late payment becomes a refund", async () => {
  await setStock(5);
  const o = await order(2);
  const row = await db.order.update({ where: { number: o.data.number }, data: { createdAt: new Date(Date.now() - 31 * 60_000) } });
  await releaseExpired();
  assert.equal(await stock(), 5);
  assert.equal(await cancelOrder(row.id), false, "cancelling twice must not add stock twice");
  assert.equal(await stock(), 5);
  assert.equal((await markPaid(row.id, "late")).paymentStatus, "REFUND_DUE");
  await db.auditLog.deleteMany({ where: { detail: { contains: row.id } } });
});

test("members earn points and lose them if the order is cancelled", async () => {
  await setStock(5);
  const joined = await call("/auth/register", { body: { name: "Member", email: mail("member"), password: PASSWORD } });
  assert.match(joined.raw, /HttpOnly/i);
  const o = await order(1, {}, joined.cookie);
  await call(`/orders/${o.data.number}/pay`, { body: { token: o.data.token } });
  assert.equal((await call("/account", { cookie: joined.cookie })).data.points, 100);
  const row = await db.order.findUniqueOrThrow({ where: { number: o.data.number } });
  await cancelOrder(row.id);
  const account = await call("/account", { cookie: joined.cookie });
  assert.equal(account.data.points, 0);
  assert.equal(account.data.orders[0].paymentStatus, "REFUND_DUE");
});

test("admin routes check who is asking", async () => {
  assert.equal((await call("/admin/overview")).status, 401);
  const shopper = await call("/auth/login", { body: { email: mail("member"), password: PASSWORD } });
  assert.equal((await call("/admin/overview", { cookie: shopper.cookie })).status, 401);
  assert.equal((await call("/admin/overview", { cookie: shopper.cookie.replace("kc_session", "kc_admin") })).status, 401, "a shop session must not open the admin panel");
  assert.equal((await call("/admin/login", { body: { email: mail("member"), password: PASSWORD } })).status, 401);
  const staff = await call("/admin/login", { body: { email: mail("staff"), password: PASSWORD } });
  assert.equal((await call("/admin/orders", { cookie: staff.cookie })).status, 200);
  assert.equal((await call("/admin/activity", { cookie: staff.cookie })).status, 403);
  assert.equal((await call("/admin/sample-data", { cookie: staff.cookie, method: "DELETE" })).status, 403);
});

test("requests from other sites are refused", async () => {
  assert.equal((await call("/auth/logout", { method: "POST", origin: "https://evil.example" })).status, 403);
  assert.equal((await call("/auth/logout", { method: "POST", origin: new URL(config.publicUrl).origin })).status, 200);
});

test("the admin can ship and deliver, in order", async () => {
  await setStock(5);
  const { cookie } = await call("/admin/login", { body: { email: mail("admin"), password: PASSWORD } });
  const o = await order(1);
  await call(`/orders/${o.data.number}/pay`, { body: { token: o.data.token } });
  const { id } = await db.order.findUniqueOrThrow({ where: { number: o.data.number } });
  const move = (body: object) => call(`/admin/orders/${id}`, { method: "PATCH", cookie, body });
  assert.equal((await move({ status: "DELIVERED" })).status, 409);
  assert.equal((await move({ status: "SHIPPED" })).status, 400, "tracking is required");
  assert.equal((await move({ status: "SHIPPED", courier: "Delhivery", tracking: "T1" })).status, 200);
  assert.equal((await move({ status: "CANCELLED" })).status, 409);
  assert.equal((await move({ status: "DELIVERED" })).status, 200);
  assert.equal((await call(`/admin/inventory/${variantId}`, { method: "PATCH", cookie, body: { stock: 50, lowStockAt: 3, expectedStock: 99 } })).status, 409, "a stale stock edit is refused");
});

test("payment signatures are verified", async () => {
  const good = createHmac("sha256", "secret").update("order|payment").digest("hex");
  assert.equal(signatureMatches("order|payment", good, "secret"), true);
  assert.equal(signatureMatches("order|other", good, "secret"), false);
  assert.equal(signatureMatches("order|payment", "short", "secret"), false);
  assert.equal((await call("/webhooks/razorpay", { body: { event: "payment.captured" } })).status, 400);
});
