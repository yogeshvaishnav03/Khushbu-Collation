import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { ZodError } from "zod";
import { config } from "./config";
import { db, HttpError, indiaDay } from "./lib";
import { admin } from "./services/admin";
import { catalog } from "./services/catalog";
import "./services/notifications";
import { orders } from "./services/orders";
import { payments, paymentWebhook } from "./services/payments";
import { users } from "./services/users";

/** The API gateway: security headers, rate limits and origin checks in front of every service. */
export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", config.hosted ? 1 : "loopback");
app.use(helmet());

const limited = { standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Wait a few minutes and try again." } };
app.use("/api", paymentWebhook);

app.use((req, _res, next) => {
  const origin = req.headers.origin;
  const ownSite = !origin || origin === new URL(config.publicUrl).origin || (config.hosted && origin === `https://${req.headers.host}`);
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !ownSite) throw new HttpError(403, "This request came from another site.");
  next();
});
app.use(["/api/auth/login", "/api/auth/register", "/api/admin/login"], rateLimit({ ...limited, windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true }));
app.use(["/api/orders", "/api/contact"], rateLimit({ ...limited, windowMs: 10 * 60_000, limit: 40, skip: (req) => req.method === "GET" }));
app.use("/api", rateLimit({ ...limited, windowMs: 60_000, limit: 600, skip: (req) => req.path.startsWith("/products") || req.path.startsWith("/media") }));

app.get("/api/media/:name", async (req, res) => {
  const media = await db.media.findUnique({ where: { name: String(req.params.name) } });
  if (!media) throw new HttpError(404, "Not found.");
  // A picture never changes under the same name, so browsers and the hosting network can keep it.
  res.set("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable").type("webp").send(Buffer.from(media.data));
});
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

app.post("/api/visit", async (req, res) => {
  let visitor = req.cookies.kc_visitor;
  if (typeof visitor !== "string" || !/^[0-9a-f-]{36}$/.test(visitor)) {
    visitor = randomUUID();
    res.cookie("kc_visitor", visitor, { httpOnly: true, sameSite: "lax", secure: config.secureCookies, maxAge: 365 * 86_400_000 });
  }
  await db.visit.createMany({ data: [{ day: indiaDay(), visitor }], skipDuplicates: true });
  res.json({ ok: true });
});

app.use("/api", catalog, users, orders, payments);
app.use("/api/admin", admin);
app.use((_req, _res) => {
  throw new HttpError(404, "Not found.");
});

app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
  if (error instanceof ZodError) {
    const fields = Object.fromEntries(error.issues.map((i) => [i.path.join("."), i.message]));
    return void res.status(400).json({ error: error.issues[0].message, fields });
  }
  const known = error as { code?: string; status?: number };
  if (known.code === "P2002") return void res.status(409).json({ error: "That name or code is already used." });
  if (known.code === "P2025") return void res.status(404).json({ error: "Not found." });
  if (known.status && known.status < 500) return void res.status(known.status).json({ error: "That request could not be read." });
  console.error(error);
  res.status(500).json({ error: "Something went wrong on our side. Try again in a moment." });
});
