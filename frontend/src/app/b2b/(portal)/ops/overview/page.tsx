import type { Metadata } from "next";
import { OverviewOps } from "@/features/b2b/ops/OverviewOps";

export const metadata: Metadata = { title: "B2B overview" };
export default function Page() { return <OverviewOps />; }
