import type { Metadata } from "next";
import { SlaOps } from "@/features/b2b/ops/SlaOps";

export const metadata: Metadata = { title: "SLA tickets" };
export default function Page() { return <SlaOps />; }
