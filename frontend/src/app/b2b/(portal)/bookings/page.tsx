import type { Metadata } from "next";
import { BookingsList } from "@/features/b2b/components/BookingsList";

export const metadata: Metadata = { title: "Bookings" };
export default function B2BBookingsPage() { return <BookingsList />; }
