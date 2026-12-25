"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, CATEGORIES, inr, messageOf, METALS, STONES, type Category, type Metal, type Product, type Stone } from "@/lib/shop";
import { useStore } from "../store";
import { Field, Icon, Photo, Sheet } from "../ui";
import { Loading, Page, td, th, useAdmin } from "./shell";

type Row = { id: string; sku: string; metal: Metal; price: number; stock: number; lowStockAt: number; image: string; product: { id: string; name: string; category: Category; active: boolean } };

function StockRow({ row, reload }: { row: Row; reload: () => void }) {
  const [stock, setStock] = useState(String(row.stock));
  const [alert, setAlert] = useState(String(row.lowStockAt));
  const { notify } = useStore();
  useEffect(() => { setStock(String(row.stock)); setAlert(String(row.lowStockAt)); }, [row]);
  const changed = stock !== String(row.stock) || alert !== String(row.lowStockAt);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    api(`/admin/inventory/${row.id}`, { method: "PATCH", body: { stock: Number(stock), lowStockAt: Number(alert), expectedStock: row.stock } })
      .then(() => notify({ text: `Saved ${row.sku}` }), (x) => notify({ text: messageOf(x) })).finally(reload);
  };
  const form = `f-${row.id}`;
  return (
    <tr>
      <td className={td}><span className="flex items-center gap-3"><span className="relative h-12 w-12 flex-none overflow-hidden rounded"><Photo src={row.image} alt="" sizes="48px" /></span><span><span className="font-semibold">{row.product.name}</span><br /><span className="text-sm text-soft">{METALS[row.metal].label}{!row.product.active && ", hidden from the shop"}</span></span></span></td>
      <td className={`${td} text-sm whitespace-nowrap`}>{row.sku}</td>
      <td className={`${td} tabular-nums`}>{inr(row.price)}</td>
      <td className={td}><input form={form} type="number" min={0} required className="input !min-h-10 w-24" value={stock} onChange={(e) => setStock(e.target.value)} aria-label={`Stock of ${row.sku}`} /></td>
      <td className={td}><input form={form} type="number" min={0} required className="input !min-h-10 w-20" value={alert} onChange={(e) => setAlert(e.target.value)} aria-label={`Alert level of ${row.sku}`} /></td>
      <td className={`${td} whitespace-nowrap`}><span className={`inline-block w-20 text-sm font-semibold ${row.stock === 0 ? "text-ruby" : row.stock <= row.lowStockAt ? "text-[#8a5200]" : "text-emerald"}`}>{row.stock === 0 ? "Sold out" : row.stock <= row.lowStockAt ? "Low" : "In stock"}</span>
        <form id={form} onSubmit={save} className="inline"><button className="btn btn-small" disabled={!changed}>Save</button></form></td>
    </tr>
  );
}

export function InventoryView() {
  const params = useSearchParams()!;
  const [low, setLow] = useState(params.get("low") === "1");
  const [q, setQ] = useState("");
  const { data, error, load } = useAdmin<Row[]>("/inventory");
  // New sales show up without a reload.
  useEffect(() => { const t = setInterval(() => document.activeElement?.tagName !== "INPUT" && load(), 20000); return () => clearInterval(t); }, [load]);
  if (!data) return <Loading error={error} />;
  const rows = data.filter((r) => (!low || r.stock <= r.lowStockAt) && `${r.product.name} ${r.sku} ${METALS[r.metal].label}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page title="Inventory" action={<input type="search" className="input max-w-xs" placeholder="Name or SKU" aria-label="Search stock" value={q} onChange={(e) => setQ(e.target.value)} />}>
      <div className="mb-4 flex gap-2"><button className="chip" aria-pressed={!low} onClick={() => setLow(false)}>All {data.length}</button><button className="chip" aria-pressed={low} onClick={() => setLow(true)}>Low or sold out {data.filter((r) => r.stock <= r.lowStockAt).length}</button></div>
      <div className="overflow-x-auto rounded-lg border border-taupe bg-[#fffdfa]">
        <table className="w-full min-w-[820px]"><thead><tr>{["Piece", "SKU", "Price", "In stock", "Alert at", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <StockRow key={r.id} row={r} reload={load} />)}</tbody></table>
        {!rows.length && <p className="p-8 text-center text-soft">{low && !q ? "Nothing is running low." : "No pieces match."}</p>}
      </div>
    </Page>
  );
}

// ---------- products ----------
type Draft = Omit<Product, "id" | "slug" | "variants" | "details"> & { id?: string; details: string; variants: { metal: Metal; sku: string; price: string; stock: string; image: string; isNew: boolean }[] };
const blank: Draft = { name: "", category: "RINGS", stones: [], note: "", description: "", details: "", images: [], featured: false, isNew: true, active: true, sort: 100, variants: [] };
const toDraft = (p: Product): Draft => ({ ...p, details: p.details.join("\n"), variants: p.variants.map((v) => ({ ...v, price: String(v.price / 100), stock: String(v.stock), isNew: false })) });

/** Hosting refuses uploads above about 4 MB, so large camera photos are made smaller in the browser first. */
async function shrink(file: File) {
  if (file.size < 3_500_000) return file;
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff"; // JPEG has no transparency
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  return small ? new File([small], "photo.jpg", { type: "image/jpeg" }) : file;
}

function Upload({ onDone, label }: { onDone: (url: string) => void; label: string }) {
  const { notify } = useStore();
  const [busy, setBusy] = useState(false);
  return (
    <label className="btn btn-line btn-small has-focus-visible:outline-2">
      {busy ? "Uploading" : label}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setBusy(true);
        await shrink(file).catch(() => file).then((file) => api<{ url: string }>("/admin/images", { file })).then((r) => onDone(r.url), (x) => notify({ text: messageOf(x) }));
        setBusy(false);
      }} />
    </label>
  );
}

function Editor({ start, onClose, onSaved }: { start: Draft; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(start);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (c: Partial<Draft>) => setD((x) => ({ ...x, ...c }));
  const setV = (m: Metal, c: Partial<Draft["variants"][number]>) => setD((x) => ({ ...x, variants: x.variants.map((v) => (v.metal === m ? { ...v, ...c } : v)) }));
  const variantImages = d.variants.map((v) => v.image);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    // The first photo decides which metal tone the shop shows first.
    const lead = d.variants.find((v) => v.image && v.image === d.images[0]) ?? d.variants.find((v) => v.image);
    const originals = start.variants.map((v) => v.image);
    const gallery = d.images.filter((i) => !variantImages.includes(i) && !originals.includes(i));
    const body = {
      name: d.name, category: d.category, stones: d.stones, note: d.note, description: d.description, featured: d.featured, isNew: d.isNew, active: d.active, sort: Number(d.sort),
      details: d.details.split("\n").map((s) => s.trim()).filter(Boolean),
      images: [...(lead ? [lead.image] : []), ...gallery],
      variants: d.variants.map((v) => ({ metal: v.metal, sku: v.sku, price: Math.round(Number(v.price) * 100), stock: Number(v.stock), image: v.image })),
    };
    try {
      await api(d.id ? `/admin/products/${d.id}` : "/admin/products", { method: d.id ? "PUT" : "POST", body });
      onSaved();
    } catch (x) {
      setError(messageOf(x)); setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 p-5 md:p-8">
      <div className="flex items-center justify-between"><h2 className="text-2xl">{d.id ? "Edit product" : "Add a product"}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div>
      <Field label="Name" value={d.name} onChange={(e) => set({ name: e.target.value })} required />
      <label className="block"><span className="mb-1.5 block text-[.9rem] font-semibold">Type</span><select className="input" value={d.category} onChange={(e) => set({ category: e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <fieldset><legend className="mb-1.5 text-[.9rem] font-semibold">Stone colours</legend><div className="flex flex-wrap gap-2">{(Object.keys(STONES) as Stone[]).map((s) => <button type="button" key={s} className="chip" aria-pressed={d.stones.includes(s)} onClick={() => set({ stones: d.stones.includes(s) ? d.stones.filter((x) => x !== s) : [...d.stones, s] })}>{STONES[s].label}</button>)}</div></fieldset>
      <Field label="Short note under the name" value={d.note} onChange={(e) => set({ note: e.target.value })} />
      <label className="block"><span className="mb-1.5 block text-[.9rem] font-semibold">Description</span><textarea className="input" rows={4} value={d.description} onChange={(e) => set({ description: e.target.value })} required /></label>
      <label className="block"><span className="mb-1.5 block text-[.9rem] font-semibold">Details, one per line</span><textarea className="input" rows={4} value={d.details} onChange={(e) => set({ details: e.target.value })} /></label>

      <h3 className="pt-2 text-xl">Metal tones and photos</h3>
      {(Object.keys(METALS) as Metal[]).map((m) => {
        const v = d.variants.find((x) => x.metal === m);
        return (
          <fieldset key={m} className="rounded-lg border border-champagne p-4">
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5 accent-bronze" checked={Boolean(v)} onChange={(e) => set({ variants: e.target.checked ? [...d.variants, { metal: m, sku: "", price: d.variants[0]?.price ?? "", stock: "0", image: "", isNew: true }] : d.variants.filter((x) => x.metal !== m) })} />{METALS[m].label}</label>
            {v && (
              <div className="mt-3 grid grid-cols-[96px_1fr] gap-4">
                <div className="space-y-2"><div className="relative h-24 w-24 overflow-hidden rounded bg-taupe">{v.image && <Photo src={v.image} alt="" sizes="96px" />}</div><Upload label="Photo" onDone={(image) => setV(m, { image })} /></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="SKU" value={v.sku} onChange={(e) => setV(m, { sku: e.target.value })} required />
                  <Field label="Price in rupees" type="number" min={1} step="0.01" value={v.price} onChange={(e) => setV(m, { price: e.target.value })} required />
                  {v.isNew ? <Field label="Starting stock" type="number" min={0} value={v.stock} onChange={(e) => setV(m, { stock: e.target.value })} required /> : <p className="self-end pb-3 text-sm text-soft">{v.stock} in stock. Change it on the Inventory page.</p>}
                </div>
              </div>
            )}
          </fieldset>
        );
      })}
      <div>
        <p className="mb-2 text-[.9rem] font-semibold">Extra photos</p>
        <div className="flex flex-wrap items-center gap-3">
          {d.images.filter((i) => !start.variants.some((v) => v.image === i) && !variantImages.includes(i)).map((i) => <span key={i} className="relative h-20 w-20 overflow-hidden rounded"><Photo src={i} alt="" sizes="80px" /><button type="button" aria-label="Remove photo" className="absolute top-1 right-1 rounded-full bg-cream p-1" onClick={() => set({ images: d.images.filter((x) => x !== i) })}><Icon name="close" size={14} /></button></span>)}
          <Upload label="Add photo" onDone={(url) => setD((x) => ({ ...x, images: [...x.images, url] }))} />
        </div>
      </div>
      <Field label="Position in the shop (1 comes first)" type="number" min={0} value={d.sort} onChange={(e) => set({ sort: Number(e.target.value) })} />
      {([["active", "Show in the shop"], ["featured", "Show on the home page"], ["isNew", "Mark as a new arrival"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2.5"><input type="checkbox" className="h-5 w-5 accent-bronze" checked={d[k]} onChange={(e) => set({ [k]: e.target.checked })} />{l}</label>)}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn w-full" disabled={busy}>Save product</button>
    </form>
  );
}

export function ProductsView() {
  const { data, error, load } = useAdmin<Product[]>("/products");
  const [edit, setEdit] = useState<Draft | null>(null);
  const { notify } = useStore();
  if (!data) return <Loading error={error} />;
  return (
    <Page title="Products" action={<button className="btn btn-small" onClick={() => setEdit(blank)}>Add a product</button>}>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.map((p) => (
          <li key={p.id}><button onClick={() => setEdit(toDraft(p))} className="flex w-full gap-4 rounded-lg border border-taupe bg-[#fffdfa] p-3 text-left hover:border-bronze">
            <span className="relative h-24 w-24 flex-none overflow-hidden rounded"><Photo src={p.images[0] ?? p.variants[0].image} alt="" sizes="96px" /></span>
            <span><span className="font-semibold">{p.name}</span><br /><span className="text-sm text-soft">{CATEGORIES[p.category]}, {p.variants.length} {p.variants.length === 1 ? "tone" : "tones"}</span><br /><span className="font-semibold">{inr(p.variants[0].price)}</span>{!p.active && <span className="block text-sm font-semibold text-ruby">Hidden from the shop</span>}</span>
          </button></li>
        ))}
      </ul>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} side="right" label="Product">
        {edit && <Editor start={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); notify({ text: "Product saved" }); }} />}
      </Sheet>
    </Page>
  );
}
