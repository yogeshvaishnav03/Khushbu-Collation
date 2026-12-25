import { Suspense } from "react";
import { ProductsView } from "@/components/admin/stock";

export default function Page() {
  return <Suspense><ProductsView /></Suspense>;
}
