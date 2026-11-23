import type { Metadata } from "next";
import { RegisterWizard } from "@/features/b2b/components/RegisterWizard";

export const metadata: Metadata = { title: "Become a partner" };

export default function B2BRegisterPage() {
  return (
    <div className="px-4 py-10">
      <RegisterWizard />
    </div>
  );
}
