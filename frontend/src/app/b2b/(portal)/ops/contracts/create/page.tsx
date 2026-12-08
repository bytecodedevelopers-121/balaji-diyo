import type { Metadata } from "next";
import { ContractCreate } from "@/features/b2b/ops/ContractForm";

export const metadata: Metadata = { title: "New contract" };
export default function Page() { return <ContractCreate />; }
