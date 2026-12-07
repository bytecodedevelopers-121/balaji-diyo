import type { Metadata } from "next";
import { SettlementsOps } from "@/features/b2b/ops/SettlementsOps";

export const metadata: Metadata = { title: "Settlements" };
export default function Page() { return <SettlementsOps />; }
