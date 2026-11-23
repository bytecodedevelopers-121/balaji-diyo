import type { Metadata } from "next";
import { SettlementsView } from "@/features/b2b/components/SettlementsView";

export const metadata: Metadata = { title: "Settlements" };
export default function B2BSettlementsPage() { return <SettlementsView />; }
