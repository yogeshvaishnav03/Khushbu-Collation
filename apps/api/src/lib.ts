import { EventEmitter } from "node:events";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextFunction, Request, Response } from "express";
import { waitUntil } from "@vercel/functions";
import jwt from "jsonwebtoken";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Order, type OrderItem, type Role } from "./generated/prisma/client";
import { config } from "./config";

// ---------- database ----------
export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
export type FullOrder = Order & { items: OrderItem[] };

// ---------- errors ----------
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- event bus: in-process today, same event names as the planned Kafka/RabbitMQ topics ----------
type Events = {
  "order.created": [FullOrder];
  "order.updated": [FullOrder];
  "stock.updated": [];
  "catalog.updated": [];
};
export const bus = new EventEmitter<Events>();

// ---------- read-through cache: in-memory today, replaceable with Redis ----------
// Hosted, several copies of the API can run at once and cannot clear each other's memory, so entries live for seconds only.
const TTL = config.hosted ? 10_000 : 15 * 60 * 1000;
const store = new Map<string, { at: number; value: unknown }>();
export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  store.set(key, { at: Date.now(), value });
  return value;
}
const clearCache = () => store.clear();

/** Work that may finish after the reply is sent. Hosting would otherwise pause it halfway. */
export const background = (work: Promise<unknown>) => waitUntil(work.catch((error) => console.error("Background work failed", error)));
bus.on("catalog.updated", clearCache);
bus.on("stock.updated", clearCache);

/** Tell the storefront to rebuild its cached pages after a catalogue change. */
async function revalidateWeb() {
  try {
    await fetch(`${config.webInternalUrl}/internal/revalidate`, {
      method: "POST",
      headers: { "x-revalidate-secret": config.revalidateSecret },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // The storefront may be starting up. Its pages also refresh on their own every minute.
  }
}
bus.on("catalog.updated", () => background(revalidateWeb()));
bus.on("stock.updated", () => background(revalidateWeb()));

// ---------- passwords ----------
const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const actual = await scryptAsync(password, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, Buffer.from(hash, "hex"));
}

// ---------- sessions: separate cookies keep the shop and the admin panel apart ----------
export type Portal = "shop" | "admin";
const COOKIES = { shop: { name: "kc_session", hours: 24 * 30 }, admin: { name: "kc_admin", hours: 8 } };
export type SessionUser = { id: string; email: string; name: string; role: Role };

const cookieOptions = (portal: Portal) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.secureCookies,
  path: "/",
  maxAge: COOKIES[portal].hours * 3600 * 1000,
});
export function startSession(res: Response, portal: Portal, userId: string) {
  const token = jwt.sign({ sub: userId, portal }, config.jwtSecret, { algorithm: "HS256", expiresIn: `${COOKIES[portal].hours}h` });
  res.cookie(COOKIES[portal].name, token, cookieOptions(portal));
}
export function endSession(res: Response, portal: Portal) {
  const { maxAge: _maxAge, ...options } = cookieOptions(portal);
  res.clearCookie(COOKIES[portal].name, options);
}
export async function readSession(req: Request, portal: Portal): Promise<SessionUser | null> {
  const token = req.cookies?.[COOKIES[portal].name];
  if (!token) return null;
  try {
    const claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    if (claims.portal !== portal || !claims.sub) return null;
    // The role is read from the database every time, so removing someone's access works at once.
    return await db.user.findUnique({ where: { id: claims.sub }, select: { id: true, email: true, name: true, role: true } });
  } catch {
    return null;
  }
}

export const requireCustomer = async (req: Request, res: Response, next: NextFunction) => {
  const user = await readSession(req, "shop");
  if (!user) throw new HttpError(401, "Sign in to continue.");
  res.locals.user = user;
  next();
};
export const requireRole =
  (...roles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const user = await readSession(req, "admin");
    if (!user) throw new HttpError(401, "Sign in to the admin panel.");
    if (!roles.includes(user.role)) throw new HttpError(403, "Your account does not have access to this.");
    res.locals.user = user;
    next();
  };

// ---------- misc ----------
export const audit = (actor: string, action: string, detail: string) => db.auditLog.create({ data: { actor, action, detail } });
export const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
/** Calendar day in India, for example 2026-01-31. */
export const indiaDay = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
