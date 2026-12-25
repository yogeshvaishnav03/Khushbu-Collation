"use client";

import { useState } from "react";
import { api, ApiError, messageOf } from "@/lib/shop";
import { Field } from "./ui";

export function ContactView() {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<ApiError | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("busy"); setError(null);
    try {
      await api("/contact", { body: Object.fromEntries(new FormData(e.currentTarget)) });
      setState("sent");
    } catch (x) {
      setError(x instanceof ApiError ? x : new ApiError(messageOf(x), 0));
      setState("idle");
    }
  }
  if (state === "sent") return <div className="py-16 text-center" role="status"><h1 className="text-3xl md:text-4xl">Message sent</h1><p className="mt-3 text-soft">We will reply to the email address you gave.</p></div>;
  const fields = error?.fields ?? {};
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-[2rem] md:text-5xl">Ask us anything</h1>
      <p className="mt-3 text-soft">About a piece, an order or a gift. If it is about an order, include the order number.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <Field label="Name" name="name" autoComplete="name" error={fields.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <div>
          <label className="block"><span className="mb-1.5 block text-[.9rem] font-semibold">Message</span><textarea name="body" rows={6} className="input" aria-invalid={Boolean(fields.body)} /></label>
          {fields.body && <p className="error">{fields.body}</p>}
        </div>
        {error && !Object.keys(fields).length && <p className="error" role="alert">{error.message}</p>}
        <button className="btn w-full md:w-auto" disabled={state === "busy"}>Send message</button>
      </form>
    </div>
  );
}
