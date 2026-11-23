import type { Metadata } from "next";
import { CatalogDetail } from "@/features/b2b/components/CatalogDetail";

export const metadata: Metadata = { title: "Package" };
export default function B2BCatalogDetailPage() { return <CatalogDetail />; }
