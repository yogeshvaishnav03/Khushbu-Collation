/** Fills an empty database with the starting catalogue, the owner account and removable sample orders. */
import { randomBytes, randomUUID } from "node:crypto";
import type { Category, Metal, OrderStatus, Prisma } from "./generated/prisma/client";
import { config } from "./config";
import { db, hashPassword, indiaDay } from "./lib";

const METALS: { metal: Metal; code: string; file: string }[] = [
  { metal: "YELLOW_GOLD", code: "YG", file: "yellow" },
  { metal: "ROSE_GOLD", code: "RG", file: "rose" },
  { metal: "SILVER", code: "SV", file: "silver" },
];
const CARE = "Keep dry, store in the velvet box and wipe with a soft cloth after wearing.";

type Seed = {
  slug: string; name: string; sku: string; category: Category; stones: string[]; note: string; rupees: number;
  lead: Metal; stock: [number, number, number]; featured?: boolean; isNew?: boolean; description: string; details: string[]; extra?: string[];
};
// Prices are the dollar prices in the UI specification at 85 rupees each. Change them in the admin panel.
const PRODUCTS: Seed[] = [
  {
    slug: "royal-radiance-necklace", name: "Royal Radiance Necklace", sku: "KC-NK-101", category: "NECKLACES", stones: ["RUBY", "EMERALD", "DIAMOND"],
    note: "Ruby red, emerald green, white", rupees: 29750, lead: "YELLOW_GOLD", stock: [6, 4, 5], featured: true, isNew: true, extra: ["/images/hero-close.webp", "/images/hero-tall.webp"],
    description: "A collar of ruby red and emerald green stones, each framed in small brilliant-cut whites, falling to a single pear drop at the centre. It is made to be the only jewellery you need with a plain neckline.",
    details: ["Simulated ruby, emerald and diamond stones", "Thirteen pear drops, the largest at the centre", "Open back that sits along the collarbone", CARE],
  },
  {
    slug: "red-diamond-solitaire-ring", name: "Red Diamond Solitaire Ring", sku: "KC-RG-201", category: "RINGS", stones: ["RUBY"],
    note: "Ruby red solitaire", rupees: 12750, lead: "ROSE_GOLD", stock: [12, 9, 2], featured: true,
    description: "One round red stone held high in six fine claws, so light reaches it from every side. The band stays slim and plain to keep the colour in charge.",
    details: ["Simulated red diamond, round cut", "Six-claw setting", "Polished band", CARE],
  },
  {
    slug: "white-diamond-tennis-bracelet", name: "White Diamond Tennis Bracelet", sku: "KC-BR-301", category: "BRACELETS", stones: ["DIAMOND"],
    note: "Brilliant white line", rupees: 19550, lead: "SILVER", stock: [7, 3, 10], featured: true,
    description: "Forty-six matched white stones in an unbroken line around the wrist. Wear it alone in the day and stack it at night.",
    details: ["Simulated diamonds, brilliant cut", "Four-claw links", "Even stones all the way round", CARE],
  },
  {
    slug: "emerald-diamond-drop-earrings", name: "Emerald Diamond Drop Earrings", sku: "KC-ER-401", category: "EARRINGS", stones: ["EMERALD", "DIAMOND"],
    note: "Emerald green pear drops", rupees: 21250, lead: "SILVER", stock: [8, 1, 11], featured: true, isNew: true,
    description: "Green pear drops swing from a round stud on a short line of white stones. The halo around each drop catches light whenever you turn your head.",
    details: ["Simulated emerald and diamond stones", "Pear drop with a single halo", "Post fitting for pierced ears", CARE],
  },
  {
    slug: "sapphire-blue-diamond-pendant", name: "Sapphire Blue Diamond Pendant", sku: "KC-NK-102", category: "NECKLACES", stones: ["SAPPHIRE", "DIAMOND"],
    note: "Sapphire blue oval", rupees: 29750, lead: "SILVER", stock: [5, 5, 7], featured: true,
    description: "A deep blue oval in a frame of white stones, hung from a marquise link on a fine cable chain.",
    details: ["Simulated sapphire and diamond stones", "Oval centre stone with halo", "Cable chain included", CARE],
  },
  {
    slug: "ruby-halo-ring", name: "Ruby Diamond Halo Ring", sku: "KC-RG-202", category: "RINGS", stones: ["RUBY", "DIAMOND"],
    note: "Cushion ruby red, white halo", rupees: 23800, lead: "YELLOW_GOLD", stock: [6, 6, 4], isNew: true, featured: true,
    description: "A cushion-shaped red stone ringed in white, with more white stones running down both shoulders of the band.",
    details: ["Simulated ruby and diamond stones", "Cushion centre stone with halo", "Stone-set shoulders", CARE],
  },
  {
    slug: "ruby-cascade-earrings", name: "Ruby Cascade Earrings", sku: "KC-ER-402", category: "EARRINGS", stones: ["RUBY", "DIAMOND"],
    note: "Long ruby red drops", rupees: 27200, lead: "ROSE_GOLD", stock: [3, 8, 6], featured: true,
    description: "The longest earrings in the collection. A graduated line of white stones leads to a red pear in a double halo.",
    details: ["Simulated ruby and diamond stones", "Double halo", "Post fitting for pierced ears", CARE],
  },
  {
    slug: "white-solitaire-ring", name: "White Diamond Solitaire Ring", sku: "KC-RG-203", category: "RINGS", stones: ["DIAMOND"],
    note: "Classic white solitaire", rupees: 14450, lead: "SILVER", stock: [9, 7, 14], featured: true,
    description: "The classic single stone ring: a round white brilliant, six claws and nothing extra.",
    details: ["Simulated diamond, round cut", "Six-claw setting", "Polished band", CARE],
  },
  {
    slug: "emerald-diamond-pendant", name: "Emerald Diamond Pendant", sku: "KC-NK-103", category: "NECKLACES", stones: ["EMERALD", "DIAMOND"],
    note: "Emerald green pear", rupees: 24650, lead: "SILVER", stock: [4, 2, 8],
    description: "A green pear stone in a bright white frame. It is the quiet match to the Emerald Diamond Drop Earrings.",
    details: ["Simulated emerald and diamond stones", "Pear centre stone with halo", "Cable chain included", CARE],
  },
  {
    slug: "sapphire-solitaire-ring", name: "Sapphire Oval Ring", sku: "KC-RG-204", category: "RINGS", stones: ["SAPPHIRE", "DIAMOND"],
    note: "Sapphire blue oval", rupees: 18700, lead: "SILVER", stock: [5, 5, 9], isNew: true,
    description: "An oval blue stone above a band set with small whites on each shoulder.",
    details: ["Simulated sapphire and diamond stones", "Oval centre stone", "Stone-set shoulders", CARE],
  },
  {
    slug: "canary-halo-ring", name: "Canary Halo Ring", sku: "KC-RG-205", category: "RINGS", stones: ["CANARY", "DIAMOND"],
    note: "Canary yellow, white halo", rupees: 20400, lead: "YELLOW_GOLD", stock: [6, 4, 0],
    description: "A warm yellow cushion stone with a white halo. In yellow gold tone the colour runs from stone to band.",
    details: ["Simulated canary and white diamond stones", "Cushion centre stone with halo", "Polished band", CARE],
  },
  {
    slug: "canary-drop-earrings", name: "Canary Drop Earrings", sku: "KC-ER-403", category: "EARRINGS", stones: ["CANARY", "DIAMOND"],
    note: "Canary yellow pear drops", rupees: 21250, lead: "YELLOW_GOLD", stock: [7, 5, 5],
    description: "Sunlit yellow pears on a short white line, bright enough for haldi and light enough for dinner.",
    details: ["Simulated canary and white diamond stones", "Pear drop with a single halo", "Post fitting for pierced ears", CARE],
  },
];

async function seedCatalogue() {
  for (const [sort, p] of PRODUCTS.entries()) {
    const image = (metal: Metal) => `/images/products/${p.slug}-${METALS.find((m) => m.metal === metal)!.file}.webp`;
    await db.product.create({
      data: {
        slug: p.slug, name: p.name, category: p.category, stones: p.stones, note: p.note, description: p.description, details: p.details,
        featured: p.featured ?? false, isNew: p.isNew ?? false, sort: sort + 1, images: [image(p.lead), ...(p.extra ?? [])],
        variants: { create: METALS.map((m, i) => ({ sku: `${p.sku}-${m.code}`, metal: m.metal, price: p.rupees * 100, stock: p.stock[i], image: image(m.metal) })) },
      },
    });
  }
}

async function seedSampleTrade() {
  const variants = await db.variant.findMany({ include: { product: true } });
  const names = ["Aarav Mehta", "Diya Shah", "Ishaan Rao", "Meera Joshi", "Kabir Singh", "Ananya Iyer", "Rohan Gupta", "Sara Khan", "Neha Patil", "Vikram Nair"];
  const cities = [["Mumbai", "Maharashtra", "400001"], ["Ahmedabad", "Gujarat", "380001"], ["Delhi", "Delhi", "110001"], ["Bengaluru", "Karnataka", "560001"]];
  let state = 20261;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647; // fixed sequence, so every install looks the same
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const now = Date.now();
  for (let i = 0; i < 64; i++) {
    const ageDays = i < 5 ? i * 0.3 : 1 + random() * 58;
    const lines = Array.from(new Set([pick(variants), ...(random() > 0.72 ? [pick(variants)] : [])]));
    const subtotal = lines.reduce((s, v) => s + v.price, 0);
    const status: OrderStatus = i === 1 ? "PENDING" : ageDays < 3 ? "PROCESSING" : ageDays < 8 ? "SHIPPED" : random() > 0.95 ? "CANCELLED" : "DELIVERED";
    const paid = status !== "PENDING" && status !== "CANCELLED";
    const name = pick(names);
    const [city, st, pincode] = pick(cities);
    const createdAt = new Date(now - ageDays * 86_400_000);
    const data: Prisma.OrderCreateInput = {
      number: `SAMPLE-${1001 + i}`, accessToken: randomBytes(24).toString("base64url"), name, email: `${name.toLowerCase().replace(" ", ".")}@example.com`, phone: "9000000000",
      line1: "Sample address", city, state: st, pincode, subtotal, total: subtotal, status, paymentStatus: paid ? "PAID" : "UNPAID", paymentProvider: "sample", isSample: true,
      createdAt, paidAt: paid ? createdAt : null, ...(["SHIPPED", "DELIVERED"].includes(status) && { courier: "Sample courier", tracking: `SAMPLE${5000 + i}` }),
      items: { create: lines.map((v) => ({ variant: { connect: { id: v.id } }, name: v.product.name, sku: v.sku, metal: v.metal, category: v.product.category, image: v.image, price: v.price, quantity: 1 })) },
    };
    await db.order.create({ data });
  }
  const visits = Array.from({ length: 90 }, (_, d) => {
    const day = indiaDay(new Date(now - d * 86_400_000));
    return Array.from({ length: 26 + Math.floor(random() * 30) }, () => ({ day, visitor: randomUUID(), sample: true }));
  });
  await db.visit.createMany({ data: visits.flat() });
}

if ((await db.product.count()) === 0) {
  await seedCatalogue();
  await db.promoCode.create({ data: { code: "WELCOME10", type: "PERCENT", value: 10, minSubtotal: 1_000_000 } });
  if (process.env.SEED_SAMPLE_ORDERS !== "false") await seedSampleTrade();
  console.log(`Added ${PRODUCTS.length} products.`);
}
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD && !(await db.user.findFirst({ where: { role: "ADMIN" } }))) {
  await db.user.create({ data: { email: ADMIN_EMAIL.toLowerCase(), name: `${config.storeName} owner`, role: "ADMIN", passwordHash: await hashPassword(ADMIN_PASSWORD) } });
  console.log("Created the admin account. Its sign-in details are in the .env file.");
}
await db.$disconnect();
