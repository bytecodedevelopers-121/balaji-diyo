import type { Metadata } from "next";
import { CatalogList } from "@/features/b2b/components/CatalogList";

export const metadata: Metadata = { title: "Catalog" };
export default function B2BCatalogPage() { return <CatalogList />; }
