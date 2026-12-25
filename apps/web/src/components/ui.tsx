"use client";

import Image from "next/image";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { STORE } from "@/lib/shop";

const PATHS = {
  menu: "M3.5 7h17M3.5 12h17M3.5 17h17",
  search: "M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6ZM15.8 15.8 20.5 20.5",
  bag: "M5 8.5h14l.8 12H4.2L5 8.5ZM8.5 11V7a3.5 3.5 0 0 1 7 0v4",
  back: "M20 12H4.5M11 5l-7 7 7 7",
  close: "M5.5 5.5l13 13M18.5 5.5l-13 13",
  filter: "M4 5h16l-6.2 7.6V19l-3.6-1.8v-4.6L4 5Z",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  down: "M6 9.5l6 6 6-6",
  plus: "M12 5.5v13M5.5 12h13",
  minus: "M5.5 12h13",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.8-3.8 3.7-5.8 7.5-5.8s6.7 2 7.5 5.8",
};
export function Icon({ name, size = 22, fill = false }: { name: keyof typeof PATHS; size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The stacked wordmark from the design boards: first word large, second small and widely spaced. */
export function Wordmark({ className = "" }: { className?: string }) {
  const [first, ...rest] = STORE.split(" ");
  return (
    <span className={`inline-flex flex-col items-center leading-none uppercase ${className}`}>
      <span className="font-mark text-[1.6em] font-medium tracking-[.06em]">{first}</span>
      {rest.length > 0 && <span className="mt-[.45em] pl-[.32em] font-sans text-[.62em] font-medium tracking-[.32em]">{rest.join(" ")}</span>}
    </span>
  );
}

/** Uploaded photos are already resized by the API, so only bundled ones go through the image optimiser. */
export function Photo({ src, alt, sizes, className = "", priority = false }: { src: string; alt: string; sizes: string; className?: string; priority?: boolean }) {
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={src.startsWith("/api/")} className={`object-cover ${className}`} />;
}

/** A native dialog, so focus trapping, Escape and the backdrop come from the browser. */
export function Sheet({ open, onClose, side, label, children }: { open: boolean; onClose: () => void; side: "left" | "right" | "bottom" | "top"; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);
  return (
    <dialog ref={ref} aria-label={label} className={`sheet sheet-${side} overflow-y-auto`} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && children}
    </dialog>
  );
}

export function Field({ label, error, children, ...input }: { label: string; error?: string; children?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="mb-1.5 block text-[.9rem] font-semibold">{label}</label>
      {children ?? <input id={id} className="input" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-e` : undefined} {...input} />}
      {error && <p id={`${id}-e`} className="error">{error}</p>}
    </div>
  );
}

export function Stepper({ quantity, max, onChange, name }: { quantity: number; max: number; onChange: (n: number) => void; name: string }) {
  const button = "grid h-11 w-11 place-items-center rounded-full hover:bg-taupe disabled:text-champagne disabled:hover:bg-transparent";
  return (
    <div className="inline-flex items-center rounded-full border border-champagne" role="group" aria-label={`Quantity of ${name}`}>
      <button className={button} onClick={() => onChange(quantity - 1)} aria-label={quantity === 1 ? `Remove ${name}` : "One less"}><Icon name="minus" size={16} /></button>
      <span className="min-w-7 text-center font-semibold tabular-nums" aria-live="polite">{quantity}</span>
      <button className={button} disabled={quantity >= max} onClick={() => onChange(quantity + 1)} aria-label="One more"><Icon name="plus" size={16} /></button>
    </div>
  );
}
