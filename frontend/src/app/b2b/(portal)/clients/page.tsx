import type { Metadata } from "next";
import { ClientsView } from "@/features/b2b/components/ClientsView";

export const metadata: Metadata = { title: "Clients" };
export default function B2BClientsPage() { return <ClientsView />; }
