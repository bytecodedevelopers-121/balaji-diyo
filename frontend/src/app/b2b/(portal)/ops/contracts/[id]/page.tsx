import type { Metadata } from "next";
import { ContractEdit } from "@/features/b2b/ops/ContractForm";

export const metadata: Metadata = { title: "Edit contract" };
export default function Page() { return <ContractEdit />; }
