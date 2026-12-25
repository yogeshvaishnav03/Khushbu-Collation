import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { ContactView } from "@/components/contact";

export const metadata: Metadata = { title: "Contact", description: "Ask about a piece, an order or a gift." };

export default function Page() {
  return (
    <>
      <Header title="Contact" fallback="/" />
      <main className="shell min-h-[60vh] pt-6 md:pt-12"><ContactView /></main>
      <Footer />
    </>
  );
}
