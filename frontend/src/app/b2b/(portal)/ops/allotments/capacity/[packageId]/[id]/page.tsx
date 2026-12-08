import type { Metadata } from "next";
import { CapacityEdit } from "@/features/b2b/ops/AllotmentForm";

export const metadata: Metadata = { title: "Departure capacity" };
export default function Page() { return <CapacityEdit />; }
