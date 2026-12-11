import type { Metadata } from "next";
import { AllotmentEdit } from "@/features/b2b/ops/AllotmentForm";

export const metadata: Metadata = { title: "Edit allotment" };
export default function Page() { return <AllotmentEdit />; }
