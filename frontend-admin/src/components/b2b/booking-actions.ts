import type { AnyB2BBooking } from "@/types/b2b";

export type BookingAction = "approve" | "changes" | "reject" | "amendment" | "cancel";

/** What staff may do with a booking in its current status. The API enforces the same rules. */
export function allowedActions(b: AnyB2BBooking): BookingAction[] {
  const departure = b.kind === "BOOKING";
  switch (b.b2bStatus) {
    case "PENDING_APPROVAL": return departure ? ["approve", "changes", "reject"] : ["approve", "reject"];
    case "CHANGES_REQUESTED": return ["reject"];
    case "CONFIRMED": return departure ? ["cancel"] : [];
    case "AMENDMENT_REQUESTED": return departure ? ["amendment", "cancel"] : [];
    default: return [];
  }
}
