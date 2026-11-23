"use client";

import { useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { ROLE_LABELS, formatDate } from "../lib/format";
import { RoleBadge } from "./badges";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Select, type Column } from "./ui";
import { usePortalUser } from "./session";
import type { B2BUserRole, MyPartner, TeamUser } from "../types";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as B2BUserRole[]).map((v) => ({ value: v, label: ROLE_LABELS[v] }));
const PASSWORD = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

export function TeamView() {
  const user = usePortalUser();
  const isAdmin = user.b2bRole === "AGENCY_ADMIN" && user.b2bPartnerStatus === "ACTIVE";
  const me = useQuery<MyPartner>("team-me", () => portal.get("partner/me"));
  const team = useQuery<TeamUser[]>(isAdmin ? "team" : null, () => portal.get("team"));
  const invite = useAction((body: Record<string, unknown>) => portal.send<TeamUser>("POST", "team/invite", body), { success: "Team member invited" });
  const update = useAction((id: string, body: { b2bRole?: B2BUserRole; isActive?: boolean; seeAllBookings?: boolean | null }) => portal.send<TeamUser>("PATCH", `team/${id}`, body), { success: "Team member updated" });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", b2bRole: "BOOKING_AGENT" as B2BUserRole, password: "" });
  const [formError, setFormError] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Team" />
        <Alert variant="warning">{me.data && me.data.status !== "ACTIVE" ? "Team management is available once your agency account is active." : "Only an agency admin can manage the team."}</Alert>
      </>
    );
  }

  const change = async (id: string, body: { b2bRole?: B2BUserRole; isActive?: boolean; seeAllBookings?: boolean | null }) => { if (await update.run(id, body)) team.reload(); };
  const submit = async () => {
    setFormError(null);
    if (!f.firstName.trim() || !f.lastName.trim()) return setFormError("Enter the member's first and last name.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setFormError("Enter a valid email.");
    if (!PASSWORD(f.password)) return setFormError("Password must be 8–72 characters with a letter and a digit.");
    if (await invite.run({ ...f, email: f.email.trim(), firstName: f.firstName.trim(), lastName: f.lastName.trim() })) { setOpen(false); setF({ ...f, firstName: "", lastName: "", email: "", password: "" }); team.reload(); }
  };

  const columns: Column<TeamUser>[] = [
    { key: "name", header: "Name", render: (u) => <div><p className="font-medium text-neutral-900">{[u.firstName, u.lastName].filter(Boolean).join(" ") || "—"}{u.id === user.userId && <span className="ml-2 text-xs text-neutral-400">(you)</span>}</p><p className="text-xs text-neutral-500">{u.email}</p></div> },
    { key: "role", header: "Role", render: (u) => <div className="flex items-center gap-2"><RoleBadge role={u.b2bRole} /><select aria-label={`Change role for ${u.email}`} className="rounded-md border border-neutral-300 px-1.5 py-1 text-xs" value={u.b2bRole ?? ""} disabled={update.pending} onChange={(e) => change(u.id, { b2bRole: e.target.value as B2BUserRole })}>{ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div> },
    {
      key: "scope", header: "Bookings visible",
      render: (u) => {
        const effective = u.b2bSeeAllBookings ?? u.b2bRole !== "BOOKING_AGENT";
        const value = u.b2bSeeAllBookings === null || u.b2bSeeAllBookings === undefined ? "default" : u.b2bSeeAllBookings ? "all" : "own";
        return (
          <div>
            <select aria-label={`Booking visibility for ${u.email}`} className="rounded-md border border-neutral-300 px-1.5 py-1 text-xs" value={value} disabled={update.pending}
              onChange={(e) => change(u.id, { seeAllBookings: e.target.value === "default" ? null : e.target.value === "all" })}>
              <option value="default">Role default</option><option value="all">All agency bookings</option><option value="own">Only their own</option>
            </select>
            <p className="mt-0.5 text-xs text-neutral-500">{effective ? "Sees all bookings" : "Sees only own bookings"}</p>
          </div>
        );
      },
    },
    { key: "status", header: "Status", render: (u) => <Badge label={u.isActive ? "Active" : "Disabled"} color={u.isActive ? "green" : "gray"} /> },
    { key: "last", header: "Last login", render: (u) => <span className="text-neutral-600">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "Never"}</span> },
    { key: "act", header: "", render: (u) => <Btn variant={u.isActive ? "outline" : "secondary"} size="sm" disabled={update.pending} onClick={() => change(u.id, { isActive: !u.isActive })}>{u.isActive ? "Deactivate" : "Activate"}</Btn> },
  ];

  return (
    <div>
      <PageHeader title="Team" action={<Btn onClick={() => { setFormError(null); invite.clearError(); setOpen(true); }}>Invite member</Btn>} />
      {(update.error || team.error) && <div className="mb-4"><Alert variant="error" onClose={update.clearError}>{update.error ?? team.error}</Alert></div>}
      <DataTable columns={columns} rows={team.data ?? []} loading={team.loading} empty="No team members yet" />
      <Modal open={open} onClose={() => setOpen(false)} title="Invite team member" footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setOpen(false)}>Cancel</Btn><Btn onClick={submit} loading={invite.pending}>Send invite</Btn></div>}>
        <div className="space-y-3">
          {(formError ?? invite.error) && <Alert variant="error">{formError ?? invite.error}</Alert>}
          <div className="grid grid-cols-2 gap-3"><Input label="First name" required value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /><Input label="Last name" required value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></div>
          <Input label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Select label="Role" value={f.b2bRole} options={ROLE_OPTIONS} onChange={(e) => setF({ ...f, b2bRole: e.target.value as B2BUserRole })} />
          <Input label="Initial password" type="password" required autoComplete="new-password" hint="Share it with the member securely; they can change it after signing in." value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </div>
      </Modal>
    </div>
  );
}
