import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { OrderView } from "@/components/order";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string }> }) {
  const { number } = await params;
  const { t } = await searchParams;
  return (
    <>
      <Header title="Your order" fallback="/account" />
      <main className="shell min-h-[60vh] pt-8 md:pt-14"><OrderView number={number} token={typeof t === "string" ? t : ""} /></main>
      <Footer />
    </>
  );
}
