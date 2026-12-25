import type { NextApiRequest, NextApiResponse } from "next";
import { db } from "../../../../../api/src/lib";

/** Uploaded product photos when hosted. Separate from the main API because the Next.js image resizer cannot read pictures through Express. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const media = await db.media.findUnique({ where: { name: String(req.query.name) } });
  if (!media) return res.status(404).json({ error: "Not found." });
  res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
  res.setHeader("Content-Type", "image/webp");
  res.send(Buffer.from(media.data));
}
