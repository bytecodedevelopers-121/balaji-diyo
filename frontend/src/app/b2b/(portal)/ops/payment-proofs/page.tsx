import type { Metadata } from "next";
import { PaymentProofsOps } from "@/features/b2b/ops/PaymentProofsOps";

export const metadata: Metadata = { title: "Payment verification" };
export default function Page() { return <PaymentProofsOps />; }
