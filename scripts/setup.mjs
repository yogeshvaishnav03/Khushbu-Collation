import { ensureEnv, prepareDatabase, startDatabase } from "./common.mjs";

ensureEnv();
const stop = await startDatabase();
try {
  prepareDatabase();
  console.log("Setup finished.");
} finally {
  await stop();
}
process.exit(0);
