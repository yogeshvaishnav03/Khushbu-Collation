/** The build that Vercel runs: prepares the online database, then builds the shop with the API inside it. */
import { API, NEXT, PRISMA, run, TSX, WEB } from "./common.mjs";

const env = process.env;
if (!env.DATABASE_URL) {
  console.error("\nDATABASE_URL is missing in Vercel. Open the project's Storage tab, create a Neon database, connect it to this project, then redeploy.");
  process.exit(1);
}
if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) console.warn("\nADMIN_EMAIL and ADMIN_PASSWORD are not set, so nobody can sign in to the admin panel yet. Add them in Vercel and redeploy.\n");
env.SEED_SAMPLE_ORDERS ??= "false";
run(API, PRISMA, "generate");
// Table changes need a direct connection. Neon provides one next to the pooled address.
const pooled = env.DATABASE_URL;
env.DATABASE_URL = env.DATABASE_URL_UNPOOLED || pooled;
run(API, PRISMA, "migrate", "deploy");
env.DATABASE_URL = pooled;
run(API, TSX, "src/seed.ts");
run(WEB, NEXT, "build");
