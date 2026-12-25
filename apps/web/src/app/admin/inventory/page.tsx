import { Suspense } from "react";
import { InventoryView } from "@/components/admin/stock";

export default function Page() {
  return <Suspense><InventoryView /></Suspense>;
}
