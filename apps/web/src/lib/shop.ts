export type Metal = "YELLOW_GOLD" | "ROSE_GOLD" | "SILVER";
export type Category = "NECKLACES" | "EARRINGS" | "RINGS" | "BRACELETS";
export type Stone = "DIAMOND" | "RUBY" | "EMERALD" | "SAPPHIRE" | "CANARY";
export type OrderStatus = "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export type Variant = { id: string; sku: string; metal: Metal; price: number; stock: number; image: string };
export type Product = {
  id: string; slug: string; name: string; category: Category; stones: Stone[]; note: string; description: string; details: string[];
  images: string[]; featured: boolean; isNew: boolean; active: boolean; sort: number; variants: Variant[];
};
export type OrderItem = { id: string; name: string; sku: string; metal: Metal; category: Category; image: string; price: number; quantity: number };
export type Order = {
  id: string; number: string; accessToken: string; name: string; email: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string;
  giftBox: boolean; subtotal: number; discount: number; shipping: number; total: number; promoCode: string | null; status: OrderStatus;
  paymentStatus: "UNPAID" | "PAID" | "REFUND_DUE"; paymentProvider: string; courier: string; tracking: string; isSample: boolean; createdAt: string; items: OrderItem[];
};

export const STORE = process.env.STORE_NAME || "Khushbu Collection";

export const METALS: Record<Metal, { label: string; short: string; swatch: string }> = {
  YELLOW_GOLD: { label: "Yellow gold tone", short: "Gold", swatch: "linear-gradient(135deg,#f3dc9c,#d2a64f 55%,#e9cb82)" },
  ROSE_GOLD: { label: "Rose gold tone", short: "Rose gold", swatch: "linear-gradient(135deg,#f6cfbd,#d99a80 55%,#efbda7)" },
  SILVER: { label: "Silver tone", short: "Silver", swatch: "linear-gradient(135deg,#f4f4f4,#b5b7ba 55%,#e4e5e7)" },
};
export const STONES: Record<Stone, { label: string; color: string }> = {
  DIAMOND: { label: "Diamond white", color: "#ffffff" },
  RUBY: { label: "Ruby red", color: "#881337" },
  EMERALD: { label: "Emerald green", color: "#0e6044" },
  SAPPHIRE: { label: "Sapphire blue", color: "#2563eb" },
  CANARY: { label: "Canary yellow", color: "#eab308" },
};
export const CATEGORIES: Record<Category, string> = { NECKLACES: "Necklaces", EARRINGS: "Earrings", RINGS: "Rings", BRACELETS: "Bracelets" };
export const STATUS: Record<OrderStatus, string> = { PENDING: "Pending", PROCESSING: "Processing", SHIPPED: "Shipped", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
export const STATES = "Andaman and Nicobar Islands,Andhra Pradesh,Arunachal Pradesh,Assam,Bihar,Chandigarh,Chhattisgarh,Dadra and Nagar Haveli and Daman and Diu,Delhi,Goa,Gujarat,Haryana,Himachal Pradesh,Jammu and Kashmir,Jharkhand,Karnataka,Kerala,Ladakh,Lakshadweep,Madhya Pradesh,Maharashtra,Manipur,Meghalaya,Mizoram,Nagaland,Odisha,Puducherry,Punjab,Rajasthan,Sikkim,Tamil Nadu,Telangana,Tripura,Uttar Pradesh,Uttarakhand,West Bengal".split(",");

const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
/** Paise to a rupee price, for example 1275000 to ₹12,750. */
export const inr = (paise: number) => (paise % 100 ? exact : whole).format(paise / 100);
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The tone a piece is shown in first: the one that matches its main photo. */
export const leadVariant = (p: Product, metal?: Metal | null) =>
  p.variants.find((v) => v.metal === metal) ?? p.variants.find((v) => v.image === p.images[0]) ?? p.variants[0];

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) {
    super(message);
  }
}
/** Browser calls to the store API. */
export async function api<T>(path: string, options: { method?: string; body?: unknown; file?: File } = {}): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method: options.method ?? (options.body || options.file ? "POST" : "GET"),
      headers: options.file ? { "content-type": options.file.type } : options.body ? { "content-type": "application/json" } : undefined,
      body: options.file ?? (options.body ? JSON.stringify(options.body) : undefined),
    });
  } catch {
    throw new ApiError("The store could not be reached. Check your connection and try again.", 0);
  }
  const data = await reply.json().catch(() => null);
  if (!reply.ok) throw new ApiError(data?.error ?? "The store is not responding. Try again in a minute.", reply.status, data?.fields);
  return data as T;
}
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");
