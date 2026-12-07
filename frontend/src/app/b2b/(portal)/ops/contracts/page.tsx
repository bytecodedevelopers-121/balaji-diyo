import type { Metadata } from "next";
import { ContractsOps } from "@/features/b2b/ops/ContractsOps";

export const metadata: Metadata = { title: "Partner contracts" };
export default function Page() { return <ContractsOps />; }
