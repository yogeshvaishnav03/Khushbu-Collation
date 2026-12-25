import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { BagView } from "@/components/bag";

export const metadata: Metadata = { title: "Shopping Bag", robots: { index: false } };

export default function Page() {
  return (
    <>
      <Header title="Shopping Bag" fallback="/collections" />
      <main className="shell min-h-[60vh] pt-6 md:pt-12"><BagView /></main>
      <Footer />
    </>
  );
}
