import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const API = path.join(ROOT, "apps/api");
export const WEB = path.join(ROOT, "apps/web");
const ENV = path.join(ROOT, ".env");
const DATA = path.join(ROOT, ".data/postgres");

/** Writes .env with fresh secrets the first time. Never touches an existing file. */
export function ensureEnv() {
  if (!existsSync(ENV)) {
    const secret = () => randomBytes(32).toString("hex");
    const dbPassword = randomBytes(12).toString("hex");
    writeFileSync(ENV, `# Private settings for this computer. Do not share this file.

STORE_NAME="Khushbu Collection"
PUBLIC_URL="http://localhost:3000"

# Admin panel sign-in: http://localhost:3000/admin
ADMIN_EMAIL="owner@khushbu.test"
ADMIN_PASSWORD="${randomBytes(9).toString("base64url")}"

# Database. EMBEDDED_DB=true runs a private PostgreSQL inside this folder.
# For hosting, set EMBEDDED_DB=false and use your provider's address.
EMBEDDED_DB=true
DATABASE_URL="postgresql://khushbu:${dbPassword}@localhost:5433/khushbu"

JWT_SECRET="${secret()}"
REVALIDATE_SECRET="${secret()}"

# Payments. While the Razorpay keys are empty, checkout runs in test mode and takes no money.
DEMO_PAYMENTS=true
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""

# Email (SendGrid, AWS SES or any SMTP). While SMTP_HOST is empty, emails are saved in .data/outbox.
SMTP_HOST=""
SMTP_PORT=587
SMTP_USER=""
SMTP_PASS=""
MAIL_FROM=""
ADMIN_ALERT_EMAIL=""

# Flat delivery charge in paise. 0 means free delivery.
SHIPPING_FEE_PAISE=0
`);
    console.log("Created .env with new private keys and an admin password.");
  }
  process.loadEnvFile(ENV);
}

/** Starts the private PostgreSQL if .env asks for it. Returns a function that stops it. */
export async function startDatabase() {
  if (process.env.EMBEDDED_DB !== "true") return async () => {};
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const url = new URL(process.env.DATABASE_URL);
  const pg = new EmbeddedPostgres({
    databaseDir: DATA, user: url.username, password: url.password, port: Number(url.port), persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: (m) => { if (/FATAL|PANIC/.test(String(m))) console.error(String(m)); },
  });
  if (!existsSync(path.join(DATA, "PG_VERSION"))) await pg.initialise();
  // If the last window was closed abruptly the database may still be running. Use it instead of failing.
  let client = pg.getPgClient();
  const running = await client.connect().then(() => true, () => false);
  if (!running) {
    await pg.start();
    client = pg.getPgClient();
    await client.connect();
  }
  const name = url.pathname.slice(1);
  const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  await client.end();
  if (!found.rowCount) await pg.createDatabase(name);
  return async () => { if (!running) await pg.stop(); };
}

const bin = (name) => path.join(ROOT, "node_modules", name);
export const PRISMA = bin("prisma/build/index.js");
export const TSX = bin("tsx/dist/cli.mjs");
export const NEXT = bin("next/dist/bin/next");
export function run(cwd, script, ...args) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${path.basename(script)} ${args.join(" ")} failed`);
}
export const launch = (cwd, script, ...args) => spawn(process.execPath, [script, ...args], { cwd, stdio: "inherit" });
/** Stops a program and everything it started. */
export function stopTree(child) {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill();
}
export function prepareDatabase() {
  if (!existsSync(path.join(API, "src/generated/prisma/client.ts"))) run(API, PRISMA, "generate");
  run(API, PRISMA, "migrate", "deploy");
  run(API, TSX, "src/seed.ts");
}
