import type { Metadata } from "next";
import { BookingEdit } from "@/features/b2b/components/BookingEdit";

export const metadata: Metadata = { title: "Edit booking" };
export default function B2BBookingEditPage() { return <BookingEdit />; }
