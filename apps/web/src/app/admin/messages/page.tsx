import { Suspense } from "react";
import { MessagesView } from "@/components/admin/more";

export default function Page() {
  return <Suspense><MessagesView /></Suspense>;
}
