import type { Metadata, Viewport } from "next";
import { MarkInside } from "@/components/header";
import { StoreProvider } from "@/components/store";
import { STORE } from "@/lib/shop";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_URL || "http://localhost:3000"),
  title: { default: `${STORE} | Artificial jewellery in ruby, emerald and sapphire`, template: `%s | ${STORE}` },
  description: "Statement necklaces, rings, earrings and bracelets in artificial ruby, emerald, sapphire and diamond, in three metal tones.",
  openGraph: { siteName: STORE, type: "website", images: ["/images/hero-wide.webp"] },
};
export const viewport: Viewport = { themeColor: "#f8f4ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <StoreProvider>{children}</StoreProvider>
        <MarkInside />
      </body>
    </html>
  );
}
