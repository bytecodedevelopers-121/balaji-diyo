"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { LifeBuoy } from "lucide-react";
import { portal, useQuery } from "../lib/api";
import { formatDateTime } from "../lib/format";
import { Alert, Badge, Btn, Card, Centered, EntityHeader, Spinner } from "./ui";
import { SLA_COLOR, TimeLeft, WithdrawRequest, prettySla } from "./RequestsView";
import { useCan } from "./session";
import type { SlaTicket } from "../types";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-neutral-500">{label}</dt><dd className="text-right text-neutral-900">{children}</dd></div>;

export function RequestDetail() {
  const { id } = useParams<{ id: string }>();
  const canUpdate = useCan("update:portal_booking");
  const [withdrawing, setWithdrawing] = useState(false);
  const { data: t, error, loading, reload } = useQuery<SlaTicket>(`sla:${id}`, () => portal.get(`sla-tickets/${id}`), { refetchMs: 60_000 });
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !t) return <Alert variant="error">{error ?? "Request not found"}</Alert>;
  const bookingId = t.bookingId ?? t.customBookingId;

  return (
    <div className="space-y-6">
      <EntityHeader
        title={t.reference ?? "Request"}
        icon={LifeBuoy}
        pills={<Badge label={prettySla(t.status)} color={SLA_COLOR[t.status]} />}
        meta={<span>{t.subject}</span>}
        action={canUpdate && bookingId && t.status !== "RESOLVED" ? <Btn variant="outline" onClick={() => setWithdrawing(true)}>Withdraw request</Btn> : undefined}
      />
      {t.status === "BREACHED" && <Alert variant="warning" title="Response time exceeded">We&apos;re past our response time on this request. It has been escalated to our operations team.</Alert>}
      <Card>
        <h2 className="mb-2 font-semibold text-neutral-900">Details</h2>
        <dl className="divide-y divide-(--b2b-hairline)">
          <Field label="Subject">{t.subject}</Field>
          <Field label="Booking">{bookingId ? <Link className="font-mono text-(--b2b-accent) hover:underline" href={`/b2b/bookings/${bookingId}`}>{t.reference ?? "Open booking"}</Link> : "—"}</Field>
          <Field label="Opened">{formatDateTime(t.createdAt)}</Field>
          <Field label="Response due">{formatDateTime(t.dueAt)} <span className="ml-1 text-xs"><TimeLeft t={t} /></span></Field>
          {t.escalatedAt && <Field label="Escalated">{formatDateTime(t.escalatedAt)}</Field>}
          {t.resolvedAt && <Field label="Resolved">{formatDateTime(t.resolvedAt)}</Field>}
        </dl>
      </Card>
      {withdrawing && <WithdrawRequest ticket={t} onClose={() => setWithdrawing(false)} onDone={reload} />}
    </div>
  );
}
