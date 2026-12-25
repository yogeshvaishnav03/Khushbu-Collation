import { revalidateTag } from "next/cache";
import { config } from "../../../../../api/src/config";

export async function POST(request: Request) {
  if (request.headers.get("x-revalidate-secret") !== config.revalidateSecret) return Response.json({ error: "Not allowed." }, { status: 403 });
  revalidateTag("catalog", { expire: 0 });
  return Response.json({ ok: true });
}
