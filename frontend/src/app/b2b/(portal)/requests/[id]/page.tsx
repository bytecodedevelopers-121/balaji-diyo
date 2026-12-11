import type { Metadata } from "next";
import { RequestDetail } from "@/features/b2b/components/RequestDetail";

export const metadata: Metadata = { title: "Request" };
export default function B2BRequestDetailPage() { return <RequestDetail />; }
