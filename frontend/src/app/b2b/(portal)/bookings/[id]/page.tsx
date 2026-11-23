import type { Metadata } from "next";
import { BookingDetail } from "@/features/b2b/components/BookingDetail";

export const metadata: Metadata = { title: "Booking" };
export default function B2BBookingDetailPage() { return <BookingDetail />; }
