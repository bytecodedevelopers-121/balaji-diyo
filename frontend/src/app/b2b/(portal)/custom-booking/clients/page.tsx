import type { Metadata } from "next";
import { CustomBookingClients } from "@/features/b2b/components/CustomBooking";

export const metadata: Metadata = { title: "Client details" };
export default function B2BCustomBookingClientsPage() { return <CustomBookingClients />; }
