import type { Metadata } from "next";
import { TransferFormView } from "@/features/b2b/components/TransferForm";

export const metadata: Metadata = { title: "Top up wallet" };
export default function B2BWalletTransferPage() { return <TransferFormView />; }
