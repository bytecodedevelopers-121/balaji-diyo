import type { Metadata } from "next";
import { AuditLogView } from "@/features/b2b/components/AuditLogView";

export const metadata: Metadata = { title: "Audit log" };
export default function B2BOpsAuditLogPage() { return <AuditLogView audience="staff" />; }
