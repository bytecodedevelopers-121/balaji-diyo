import type { Metadata } from "next";
import { RequestsView } from "@/features/b2b/components/RequestsView";

export const metadata: Metadata = { title: "Requests" };
export default function B2BRequestsPage() { return <RequestsView />; }
