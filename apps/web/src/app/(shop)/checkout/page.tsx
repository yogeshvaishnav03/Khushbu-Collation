import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { CheckoutView } from "@/components/checkout";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function Page() {
  return (
    <>
      <Header title="Checkout" fallback="/bag" />
      <main className="shell min-h-[60vh] pt-6 md:pt-12"><CheckoutView /></main>
      <Footer />
    </>
  );
}
