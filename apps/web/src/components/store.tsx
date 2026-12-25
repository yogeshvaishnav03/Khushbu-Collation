"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, messageOf } from "@/lib/shop";
import { Icon } from "./ui";

export type Line = { variantId: string; quantity: number };
type Bag = { lines: Line[]; promo: string; giftBox: boolean };
type Toast = { text: string; link?: { href: string; label: string } };
type Store = Bag & {
  ready: boolean;
  count: number;
  add: (variantId: string, max: number) => boolean;
  setQuantity: (variantId: string, quantity: number) => void;
  setBag: (change: Partial<Bag>) => void;
  clear: () => void;
  notify: (toast: Toast) => void;
  wishlist: string[];
  toggleWish: (productId: string, name: string) => void;
  refreshWishlist: () => void;
};

const EMPTY: Bag = { lines: [], promo: "", giftBox: true };
const KEY = "kc-bag";
const Context = createContext<Store | null>(null);
export const useStore = () => useContext(Context)!;

function load(): Bag {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved || !Array.isArray(saved.lines)) return EMPTY;
    const lines = saved.lines.filter((l: Line) => typeof l?.variantId === "string" && Number.isInteger(l.quantity) && l.quantity > 0);
    return { lines, promo: String(saved.promo ?? ""), giftBox: saved.giftBox !== false };
  } catch {
    return EMPTY;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [bag, setState] = useState<Bag>(EMPTY);
  const [ready, setReady] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isAdmin = usePathname()!.startsWith("/admin");

  const refreshWishlist = useCallback(() => {
    api<string[]>("/wishlist").then(setWishlist, () => {});
  }, []);

  useEffect(() => {
    setState(load());
    setReady(true);
    const sync = (e: StorageEvent) => e.key === KEY && setState(load()); // another tab changed the bag
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (isAdmin) return;
    refreshWishlist();
    api("/visit", { method: "POST" }).catch(() => {});
  }, [isAdmin, refreshWishlist]);

  const update = useCallback((change: (b: Bag) => Bag) => {
    setState((current) => {
      const next = change(current);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Private browsing can block storage. The bag still works until the tab closes.
      }
      return next;
    });
  }, []);
  const notify = useCallback((next: Toast) => {
    clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...bag, ready, wishlist, notify, refreshWishlist,
      count: bag.lines.reduce((s, l) => s + l.quantity, 0),
      add(variantId, max) {
        const has = bag.lines.find((l) => l.variantId === variantId)?.quantity ?? 0;
        if (has >= Math.min(max, 20)) return false;
        update((b) => ({
          ...b,
          lines: has ? b.lines.map((l) => (l.variantId === variantId ? { ...l, quantity: l.quantity + 1 } : l)) : [...b.lines, { variantId, quantity: 1 }],
        }));
        return true;
      },
      setQuantity: (variantId, quantity) =>
        update((b) => ({ ...b, lines: quantity < 1 ? b.lines.filter((l) => l.variantId !== variantId) : b.lines.map((l) => (l.variantId === variantId ? { ...l, quantity } : l)) })),
      setBag: (change) => update((b) => ({ ...b, ...change })),
      clear: () => update(() => EMPTY),
      async toggleWish(productId, name) {
        const saved = wishlist.includes(productId);
        try {
          await api(`/wishlist/${productId}`, { method: saved ? "DELETE" : "PUT" });
          setWishlist((w) => (saved ? w.filter((x) => x !== productId) : [...w, productId]));
          notify({ text: saved ? `Removed ${name} from your wishlist` : `Saved ${name} to your wishlist` });
        } catch (error) {
          notify({ text: messageOf(error).startsWith("Sign in") ? "Sign in to save pieces to your wishlist" : messageOf(error), link: { href: "/account", label: "Sign in" } });
        }
      },
    }),
    [bag, ready, wishlist, notify, refreshWishlist, update],
  );

  return (
    <Context value={value}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center md:bottom-8">
        {toast && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-ink py-2.5 pr-5 pl-4 text-[.95rem] text-cream shadow-lg">
            <span className="text-gold"><Icon name="check" size={18} /></span>
            {toast.text}
            {toast.link && <Link href={toast.link.href} className="font-semibold text-taupe underline underline-offset-4" onClick={() => setToast(null)}>{toast.link.label}</Link>}
          </div>
        )}
      </div>
    </Context>
  );
}
