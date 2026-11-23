import type { Metadata } from "next";
import { WalletView } from "@/features/b2b/components/WalletView";

export const metadata: Metadata = { title: "Wallet & credit" };
export default function B2BWalletPage() { return <WalletView />; }
