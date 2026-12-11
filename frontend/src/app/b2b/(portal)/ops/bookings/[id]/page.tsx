import type { Metadata } from "next";
import { BookingOpsDetail } from "@/features/b2b/ops/BookingOpsDetail";

export const metadata: Metadata = { title: "B2B booking" };
export default function Page() { return <BookingOpsDetail />; }
