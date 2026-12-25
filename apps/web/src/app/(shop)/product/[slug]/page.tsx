import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlainGrid } from "@/components/catalog";
import { Footer, Header } from "@/components/header";
import { ProductView } from "@/components/product";
import { getProducts } from "@/lib/server";
import { leadVariant, STORE } from "@/lib/shop";

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 60;
export const generateStaticParams = async () => (await getProducts()).map(({ slug }) => ({ slug }));
const find = async (props: Props) => {
  const { slug } = await props.params;
  const products = await getProducts();
  return { products, product: products.find((p) => p.slug === slug) };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { product } = await find(props);
  if (!product) return {};
  return { title: product.name, description: product.description, alternates: { canonical: `/product/${product.slug}` }, openGraph: { title: product.name, images: product.images.slice(0, 1) } };
}

export default async function Page(props: Props) {
  const { products, product } = await find(props);
  if (!product) notFound();
  const others = products
    .filter((p) => p.id !== product.id)
    .map((p) => ({ p, score: p.stones.filter((s) => s !== "DIAMOND" && product.stones.includes(s)).length * 2 + Number(p.category !== product.category) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.p);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: product.name, description: product.description, image: product.images.map((i) => `${process.env.PUBLIC_URL}${i}`),
    brand: { "@type": "Brand", name: STORE }, sku: leadVariant(product).sku,
    offers: product.variants.map((v) => ({ "@type": "Offer", sku: v.sku, priceCurrency: "INR", price: v.price / 100, availability: `https://schema.org/${v.stock > 0 ? "InStock" : "OutOfStock"}` })),
  };
  return (
    <div className="max-md:pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Header overlay fallback="/collections" />
      <main>
        <ProductView key={product.id} product={product} />
        <section className="shell mt-16 md:mt-24">
          <h2 className="mb-6 text-[1.7rem] md:text-3xl">Goes well with</h2>
          <PlainGrid products={others} />
        </section>
      </main>
      <Footer />
    </div>
  );
}
