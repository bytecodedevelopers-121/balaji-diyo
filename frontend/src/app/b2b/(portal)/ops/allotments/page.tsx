import type { Metadata } from "next";
import { AllotmentsOps } from "@/features/b2b/ops/AllotmentsOps";

export const metadata: Metadata = { title: "Allotments and capacity" };
export default function Page() { return <AllotmentsOps />; }
