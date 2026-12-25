import { existsSync } from "node:fs";
import path from "node:path";
import { API, ensureEnv, launch, NEXT, prepareDatabase, run, startDatabase, stopTree, TSX, WEB } from "./common.mjs";

const mode = process.argv[2];
const dev = mode === "dev";
ensureEnv();
const stopDatabase = await startDatabase();
const children = [];
let closing = false;
async function close(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) stopTree(child);
  await stopDatabase().catch(() => {});
  process.exit(code);
}
process.on("SIGINT", () => close());
process.on("SIGTERM", () => close());
process.on("SIGHUP", () => close());

try {
  prepareDatabase();
  const watch = (child) => {
    children.push(child);
    child.on("exit", (code) => close(code ?? 1));
  };
  watch(launch(API, TSX, ...(dev ? ["watch"] : []), "src/index.ts"));
  // Building reads the catalogue, so the API has to answer first.
  for (let i = 0; ; i++) {
    if (await fetch(`http://127.0.0.1:${process.env.API_PORT || 4000}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("The API did not start.");
    await new Promise((r) => setTimeout(r, 500));
  }
  if (mode === "build" || (!dev && !existsSync(path.join(WEB, ".next/BUILD_ID")))) run(WEB, NEXT, "build");
  if (mode === "build") await close();
  watch(launch(WEB, NEXT, dev ? "dev" : "start", "-p", "3000"));
  console.log("\nShop:  http://localhost:3000\nAdmin: http://localhost:3000/admin  (sign-in details are in .env)\nPress Ctrl+C to stop.\n");
} catch (error) {
  console.error(error.message);
  await close(1);
}
