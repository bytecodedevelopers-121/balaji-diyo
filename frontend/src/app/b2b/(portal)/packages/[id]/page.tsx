import type { Metadata } from "next";
import { PackageDetail } from "@/features/b2b/components/PackageDetail";

export const metadata: Metadata = { title: "Package" };
export default function B2BPackageDetailPage() { return <PackageDetail />; }
