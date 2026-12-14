import type { Metadata } from "next";
import { BookingDashboard } from "@/features/b2b/ops/BookingDashboard";

export const metadata: Metadata = { title: "Booking dashboard" };
export default function Page() { return <BookingDashboard />; }
