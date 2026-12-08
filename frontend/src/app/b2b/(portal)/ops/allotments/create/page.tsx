import type { Metadata } from "next";
import { AllotmentCreate } from "@/features/b2b/ops/AllotmentForm";

export const metadata: Metadata = { title: "New allotment" };
export default function Page() { return <AllotmentCreate />; }
