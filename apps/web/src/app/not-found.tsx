import Link from "next/link";
import { Footer, Header } from "@/components/header";

export default function NotFound() {
  return (
    <>
      <Header title="Not found" />
      <main className="shell py-24 text-center">
        <h1 className="text-4xl">We could not find that page</h1>
        <p className="mt-3 text-soft">The piece may have been retired, or the link may be old.</p>
        <Link href="/collections" className="btn mt-7">Browse the collection</Link>
      </main>
      <Footer />
    </>
  );
}
