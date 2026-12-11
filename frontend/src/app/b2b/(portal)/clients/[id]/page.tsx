import type { Metadata } from "next";
import { ClientDetailView } from "@/features/b2b/components/ClientDetailView";

export const metadata: Metadata = { title: "Client" };
export default function B2BClientDetailPage() { return <ClientDetailView />; }
