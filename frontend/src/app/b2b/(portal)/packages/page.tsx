import type { Metadata } from "next";
import { PackagesList } from "@/features/b2b/components/PackagesList";

export const metadata: Metadata = { title: "Packages" };
export default function B2BPackagesPage() { return <PackagesList />; }
