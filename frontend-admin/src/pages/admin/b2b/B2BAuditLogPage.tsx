import { useEffect } from "react";
import { AdminCanvas } from "@/components/b2b/admin-kit";
import { AuditLogPanel } from "@/components/b2b/AuditLogPanel";
import { PageHead } from "@/components/b2b/ops-ui";
import { COMPANY_INFO } from "@/constants";

export default function B2BAuditLogPage() {
  useEffect(() => { document.title = `B2B Audit Log | ${COMPANY_INFO.name} Admin`; }, []);
  return (
    <AdminCanvas>
      <PageHead title="B2B audit log" description="What agencies and staff did, and when." />
      <AuditLogPanel />
    </AdminCanvas>
  );
}
