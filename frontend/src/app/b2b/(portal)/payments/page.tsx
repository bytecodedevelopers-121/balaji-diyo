import type { Metadata } from "next";
import { PaymentsView } from "@/features/b2b/components/PaymentsView";

export const metadata: Metadata = { title: "Payments" };
export default function B2BPaymentsPage() { return <PaymentsView />; }
