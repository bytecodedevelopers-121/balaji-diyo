import { useEffect } from "react";
import { AdminCanvas } from "@/components/b2b/admin-kit";
import { PaymentProofsPanel } from "@/components/b2b/PaymentProofsPanel";
import { PageHead } from "@/components/b2b/ops-ui";
import { COMPANY_INFO } from "@/constants";

export default function B2BPaymentProofsPage() {
  useEffect(() => { document.title = `B2B Payment Receipts | ${COMPANY_INFO.name} Admin`; }, []);
  return (
    <AdminCanvas>
      <PageHead title="Payment receipts" description="Transfer receipts from agencies. Check each one against your bank statement, then approve it to pay the booking or credit the wallet." />
      <PaymentProofsPanel />
    </AdminCanvas>
  );
}
