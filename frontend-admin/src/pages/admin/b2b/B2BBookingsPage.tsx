import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { AdminCanvas, UnderlineTabs } from "@/components/b2b/admin-kit";
import { BookingsWorkspace } from "@/components/b2b/BookingsWorkspace";
import { TravelBoard } from "@/components/b2b/TravelBoard";
import { PageHead } from "@/components/b2b/ops-ui";
import { COMPANY_INFO } from "@/constants";

type View = "bookings" | "travel";

/** Bookings from every agency: the approval queues, and who travels next. */
export default function B2BBookingsPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "travel" ? "travel" : "bookings";
  useEffect(() => { document.title = `B2B Bookings | ${COMPANY_INFO.name} Admin`; }, []);
  return (
    <AdminCanvas>
      <PageHead title="B2B Bookings" description="Approve and manage what agencies book, and see who travels next." />
      <div className="mb-4 border-b border-slate-200">
        <UnderlineTabs<View> label="Booking views" value={view} onChange={(v) => setParams(v === "travel" ? { view: v } : {}, { replace: true })} tabs={[{ value: "bookings", label: "Bookings" }, { value: "travel", label: "By travel date" }]} />
      </div>
      {view === "travel" ? <TravelBoard /> : <BookingsWorkspace />}
    </AdminCanvas>
  );
}
