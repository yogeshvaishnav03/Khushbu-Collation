import type { IncomingMessage, ServerResponse } from "node:http";
import { app } from "./app";
import { background } from "./lib";
import { releaseExpired } from "./services/orders";

let lastRelease = 0;

/** Runs the API inside the Next.js app. There is no always-on process, so visits trigger the release of unpaid orders. */
export function handle(req: IncomingMessage, res: ServerResponse) {
  if (Date.now() - lastRelease > 60_000) {
    lastRelease = Date.now();
    background(releaseExpired());
  }
  // Next.js adds its own helpers to these objects. Remove them so that Express uses its own.
  for (const key of ["query", "cookies", "body"]) delete (req as unknown as Record<string, unknown>)[key];
  for (const key of ["status", "send", "json", "redirect"]) delete (res as unknown as Record<string, unknown>)[key];
  return new Promise<void>((resolve) => {
    res.once("close", resolve);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
