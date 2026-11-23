import type { Metadata } from "next";
import { Suspense } from "react";
import { Checkout } from "@/features/b2b/components/Checkout";

export const metadata: Metadata = { title: "Checkout" };
export default function B2BCheckoutPage() { return <Suspense><Checkout /></Suspense>; }
