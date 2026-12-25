import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { AccountView } from "@/components/account";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default function Page() {
  return (
    <>
      <Header title="Account" fallback="/" />
      <main className="shell min-h-[60vh] pt-6 md:pt-12"><AccountView /></main>
      <Footer />
    </>
  );
}
