import type { Metadata } from "next";
import { WalletAdjustView } from "@/features/b2b/ops/WalletAdjustForm";

export const metadata: Metadata = { title: "Wallet adjustment" };
export default function Page() { return <WalletAdjustView />; }
