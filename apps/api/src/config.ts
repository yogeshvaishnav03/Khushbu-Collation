import { createHmac } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "../../..");
try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch {
  // No .env file: rely on real environment variables (production hosting).
}

const env = process.env;
const need = (key: string) => {
  const value = env[key];
  if (!value) throw new Error(`${key} is not set. Run "npm run setup" or add it to .env.`);
  return value;
};

/** On Vercel the API runs inside the Next.js app. EMBED_API=true does the same on any computer. */
const hosted = Boolean(env.VERCEL) || env.EMBED_API === "true";
const publicUrl = env.PUBLIC_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const razorpay =
  env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
    ? { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || "" }
    : null;

const databaseUrl = need("DATABASE_URL");
/** Hosted, a key that was not set is made from the private database address, which holds a long random password. */
const key = (name: string) => env[name] || (hosted ? createHmac("sha256", databaseUrl).update(name).digest("hex") : need(name));

export const config = {
  hosted,
  storeName: env.STORE_NAME || "Khushbu Collection",
  databaseUrl,
  jwtSecret: key("JWT_SECRET"),
  revalidateSecret: key("REVALIDATE_SECRET"),
  port: Number(env.API_PORT || 4000),
  publicUrl,
  webInternalUrl: env.WEB_INTERNAL_URL || publicUrl,
  secureCookies: publicUrl.startsWith("https://"),
  shippingFee: Number(env.SHIPPING_FEE_PAISE || 0),
  razorpay,
  /** Test checkout with no real money. Ignored as soon as Razorpay keys exist. */
  demoPayments: !razorpay && env.DEMO_PAYMENTS === "true",
  smtp: env.SMTP_HOST
    ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER || "", pass: env.SMTP_PASS || "" }
    : null,
  mailFrom: env.MAIL_FROM || "store@example.com",
  adminAlertEmail: env.ADMIN_ALERT_EMAIL || env.ADMIN_EMAIL || "",
  outboxDir: path.join(ROOT, ".data/outbox"),
};

/** Unpaid orders hold their stock for this long, then release it. */
export const RESERVATION_MINUTES = 30;
/** Privé loyalty: one point for every 100 rupees paid. */
export const PAISE_PER_POINT = 100 * 100;
