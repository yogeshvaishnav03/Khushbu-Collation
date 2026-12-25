/** The build that Vercel runs: prepares the online database, then builds the shop with the API inside it. */
import { API, NEXT, PRISMA, run, TSX, WEB } from "./common.mjs";

const env = process.env;
const missing = ["DATABASE_URL", "JWT_SECRET", "REVALIDATE_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"].filter((key) => !env[key]);
if (missing.length) {
  console.error(`\nThese settings are missing in Vercel: ${missing.join(", ")}`);
  if (missing.includes("DATABASE_URL")) console.error("Open the project's Storage tab, create a Neon database, connect it to this project, then redeploy.");
  process.exit(1);
}
env.SEED_SAMPLE_ORDERS ??= "false";
run(API, PRISMA, "generate");
// Table changes need a direct connection. Neon provides one next to the pooled address.
const pooled = env.DATABASE_URL;
env.DATABASE_URL = env.DATABASE_URL_UNPOOLED || pooled;
run(API, PRISMA, "migrate", "deploy");
env.DATABASE_URL = pooled;
run(API, TSX, "src/seed.ts");
run(WEB, NEXT, "build");
