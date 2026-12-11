import type { Metadata } from "next";
import { BookingsOps } from "@/features/b2b/ops/BookingsOps";

export const metadata: Metadata = { title: "B2B bookings" };
export default function Page() { return <BookingsOps />; }
