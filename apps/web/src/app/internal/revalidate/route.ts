import { revalidateTag } from "next/cache";

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || request.headers.get("x-revalidate-secret") !== secret) return Response.json({ error: "Not allowed." }, { status: 403 });
  revalidateTag("catalog", { expire: 0 });
  return Response.json({ ok: true });
}
