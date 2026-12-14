import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomBookingDetails } from "@/features/b2b/components/CustomBooking";

export const metadata: Metadata = { title: "Custom booking" };
export default function B2BCustomBookingPage() { return <Suspense><CustomBookingDetails /></Suspense>; }
