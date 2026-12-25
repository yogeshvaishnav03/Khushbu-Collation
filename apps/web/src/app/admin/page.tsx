import { Suspense } from "react";
import { OverviewView } from "@/components/admin/overview";

export default function Page() {
  return <Suspense><OverviewView /></Suspense>;
}
