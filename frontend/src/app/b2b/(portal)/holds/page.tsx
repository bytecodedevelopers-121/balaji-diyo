import type { Metadata } from "next";
import { HoldsList } from "@/features/b2b/components/HoldsList";

export const metadata: Metadata = { title: "Seat holds" };
export default function B2BHoldsPage() { return <HoldsList />; }
