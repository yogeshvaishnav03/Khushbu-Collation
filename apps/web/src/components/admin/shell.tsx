"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, messageOf, STORE } from "@/lib/shop";
import { Field, Icon, Sheet, Wordmark } from "../ui";

type Me = { name: string; email: string; role: "STAFF" | "ADMIN" };
const MeContext = createContext<Me>(null!);
export const useMe = () => useContext(MeContext);

/** Loads admin data. A finished session sends the person back to the sign-in form. */
export function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api<T>(`/admin${path}`).then(
        (d) => { setData(d); setError(""); },
        (e) => (e instanceof ApiError && e.status === 401 ? location.reload() : setError(messageOf(e))),
      ),
    [path],
  );
  useEffect(() => void load(), [load]);
  return { data, error, load, setData };
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl md:text-4xl">{title}</h1>{action}</div>
      {children}
    </>
  );
}
export function Loading({ error }: { error: string }) {
  return <p className={error ? "error" : "text-soft"} role={error ? "alert" : undefined}>{error || "Loading"}</p>;
}
export const card = "rounded-lg border border-taupe bg-[#fffdfa] p-5";
export const th = "border-b border-champagne px-3 py-2.5 text-left text-sm font-semibold whitespace-nowrap";
export const td = "border-b border-taupe px-3 py-3 align-middle";

const NAV: [string, string, boolean][] = [
  ["/admin", "Overview", false], ["/admin/orders", "Orders", false], ["/admin/inventory", "Inventory", false], ["/admin/products", "Products", true],
  ["/admin/promos", "Promo codes", true], ["/admin/messages", "Messages", false], ["/admin/activity", "Activity log", true],
];

function SignIn({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/admin/login", { body: Object.fromEntries(new FormData(e.currentTarget)) });
      onDone();
    } catch (x) {
      setError(messageOf(x));
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.webp" alt={STORE} width={200} height={223} className="mx-auto" />
        <h1 className="mt-6 text-center text-2xl">Admin panel</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email" name="email" type="email" autoComplete="username" required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn w-full" disabled={busy}>Sign in</button>
        </form>
      </div>
    </main>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>();
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  const load = useCallback(() => {
    api<Me>("/admin/me").then(setMe, (e) => (e instanceof ApiError && [401, 403].includes(e.status) ? setMe(null) : setError(messageOf(e))));
  }, []);
  useEffect(load, [load]);
  useEffect(() => setMenu(false), [pathname]);
  if (error) return <main className="shell py-24"><p className="error">{error}</p></main>;
  if (me === undefined) return null;
  if (me === null) return <SignIn onDone={load} />;

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5" aria-label="Admin">
      {NAV.filter(([, , owner]) => !owner || me.role === "ADMIN").map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="rounded-md px-3 py-2.5 font-medium hover:bg-white/10 aria-[current=page]:bg-[#d9bd8c] aria-[current=page]:text-ink">{label}</Link>
      ))}
      <Link href="/" className="mt-auto rounded-md px-3 py-2.5 hover:bg-white/10">Open the shop</Link>
      <button className="rounded-md px-3 py-2.5 text-left hover:bg-white/10" onClick={() => api("/admin/logout", { method: "POST" }).then(() => setMe(null), (e) => setError(messageOf(e)))}>Sign out</button>
    </nav>
  );
  return (
    <MeContext value={me}>
      <div className="md:grid md:min-h-dvh md:grid-cols-[220px_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col bg-velvet p-4 text-[#eadfce] md:flex"><Link href="/admin" className="mb-7 py-3 text-center"><Wordmark className="text-[.9rem] text-[#d9bd8c]" /></Link>{nav}</aside>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-velvet px-2 text-[#d9bd8c] md:hidden">
          <button className="icon-btn" aria-label="Open menu" onClick={() => setMenu(true)}><Icon name="menu" /></button><Wordmark className="text-[.75rem]" />
        </header>
        <Sheet open={menu} onClose={() => setMenu(false)} side="left" label="Admin menu">
          <div className="flex h-full flex-col bg-velvet p-4 text-[#eadfce]"><button className="icon-btn mb-4" aria-label="Close menu" onClick={() => setMenu(false)}><Icon name="close" /></button>{nav}</div>
        </Sheet>
        <main className="min-w-0 px-4 py-6 md:px-9 md:py-9">{children}</main>
      </div>
    </MeContext>
  );
}
