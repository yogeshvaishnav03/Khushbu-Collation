import { Suspense } from "react";
import { OrdersView } from "@/components/admin/orders";

export default function Page() {
  return <Suspense><OrdersView /></Suspense>;
}
