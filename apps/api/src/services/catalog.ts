import { Router } from "express";
import { cached, db, HttpError } from "../lib";

export const catalog = Router();

export const loadProducts = () =>
  db.product.findMany({
    where: { active: true, variants: { some: {} } },
    orderBy: [{ sort: "asc" }, { createdAt: "desc" }],
    include: { variants: { orderBy: { metal: "asc" }, omit: { lowStockAt: true } } },
  });
export const listProducts = () => cached("products", loadProducts);

catalog.get("/products", async (_req, res) => {
  res.json(await listProducts());
});

catalog.get("/products/:slug", async (req, res) => {
  const product = (await listProducts()).find((p) => p.slug === req.params.slug);
  if (!product) throw new HttpError(404, "We could not find that piece.");
  res.json(product);
});
