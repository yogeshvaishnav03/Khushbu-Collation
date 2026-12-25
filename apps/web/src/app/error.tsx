"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shell py-28 text-center">
      <h1 className="text-4xl">This page did not load</h1>
      <p className="mt-3 text-soft">The store may be restarting. Your bag is safe.</p>
      <button className="btn mt-7" onClick={reset}>Try again</button>
    </main>
  );
}
