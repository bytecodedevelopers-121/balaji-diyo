import type { Metadata } from "next";
import { WalletsOps } from "@/features/b2b/ops/WalletsOps";

export const metadata: Metadata = { title: "Wallets" };
export default function Page() { return <WalletsOps />; }
