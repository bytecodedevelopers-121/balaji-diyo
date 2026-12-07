"use client";

import { useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { ROLE_LABELS, formatDate } from "../lib/format";
import { RoleBadge } from "./badges";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Select, type Column } from "./ui";
import { useCan, usePortalUser } from "./session";
import type { AgencyRole, AgencyRoles, B2BUserRole, MyPartner, TeamUser } from "../types";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as B2BUserRole[]).map((v) => ({ value: v, label: ROLE_LABELS[v] }));
const PASSWORD = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

export function TeamView() {
  const user = usePortalUser();
  const canManage = useCan("read:portal_team");
  const isAdmin = canManage && user.b2bPartnerStatus === "ACTIVE";
  const me = useQuery<MyPartner>("team-me", () => portal.get("partner/me"));
  const team = useQuery<TeamUser[]>(isAdmin ? "team" : null, () => portal.get("team"));
  const roles = useQuery<AgencyRoles>(isAdmin ? "team-roles" : null, () => portal.get("team/roles"));
  const custom = (roles.data?.roles ?? []).filter((r) => !r.builtIn);
  const roleOptions = [...ROLE_OPTIONS.map((o) => ({ value: `b2b:${o.value}`, label: o.label })), ...custom.map((r) => ({ value: `role:${r.id}`, label: `${r.name} (custom)` }))];
  /** Select value → request fields. */
  const roleBody = (v: string) => (v.startsWith("role:") ? { roleId: v.slice(5) } : { b2bRole: v.slice(4) as B2BUserRole });
  const roleValue = (u: TeamUser) => (u.role?.b2bPartnerId ? `role:${u.role.id}` : `b2b:${u.b2bRole}`);
  const invite = useAction((body: Record<string, unknown>) => portal.send<TeamUser>("POST", "team/invite", body), { success: "Team member invited" });
  const update = useAction((id: string, body: { b2bRole?: B2BUserRole; roleId?: string; isActive?: boolean; seeAllBookings?: boolean | null }) => portal.send<TeamUser>("PATCH", `team/${id}`, body), { success: "Team member updated" });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", role: "b2b:BOOKING_AGENT", password: "" });
  const [editing, setEditing] = useState<Partial<AgencyRole> | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Team" />
        <Alert variant="warning">{me.data && me.data.status !== "ACTIVE" ? "Team management is available once your agency account is active." : "Only an agency admin can manage the team."}</Alert>
      </>
    );
  }

  const change = async (id: string, body: { b2bRole?: B2BUserRole; roleId?: string; isActive?: boolean; seeAllBookings?: boolean | null }) => { if (await update.run(id, body)) team.reload(); };
  const submit = async () => {
    setFormError(null);
    if (!f.firstName.trim() || !f.lastName.trim()) return setFormError("Enter the member's first and last name.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setFormError("Enter a valid email.");
    if (!PASSWORD(f.password)) return setFormError("Password must be 8–72 characters with a letter and a digit.");
    if (await invite.run({ email: f.email.trim(), firstName: f.firstName.trim(), lastName: f.lastName.trim(), password: f.password, ...roleBody(f.role) })) { setOpen(false); setF({ ...f, firstName: "", lastName: "", email: "", password: "" }); team.reload(); }
  };

  const columns: Column<TeamUser>[] = [
    { key: "name", header: "Name", render: (u) => <div><p className="font-medium text-neutral-900">{[u.firstName, u.lastName].filter(Boolean).join(" ") || "—"}{u.id === user.userId && <span className="ml-2 text-xs text-neutral-400">(you)</span>}</p><p className="text-xs text-neutral-500">{u.email}</p></div> },
    { key: "role", header: "Role", render: (u) => <div className="flex items-center gap-2">{u.role?.b2bPartnerId ? <Badge label={u.role.name} color="indigo" /> : <RoleBadge role={u.b2bRole} />}<select aria-label={`Change role for ${u.email}`} className="rounded-md border border-neutral-300 px-1.5 py-1 text-xs" value={roleValue(u)} disabled={update.pending} onChange={(e) => change(u.id, roleBody(e.target.value))}>{roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div> },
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
      <RolesSection roles={roles.data} onEdit={setEditing} onChanged={() => { roles.reload(); team.reload(); }} />
      {editing && <RoleEditor role={editing} catalogue={roles.data?.catalogue ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); roles.reload(); }} />}
      <Modal open={open} onClose={() => setOpen(false)} title="Invite team member" footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setOpen(false)}>Cancel</Btn><Btn onClick={submit} loading={invite.pending}>Send invite</Btn></div>}>
        <div className="space-y-3">
          {(formError ?? invite.error) && <Alert variant="error">{formError ?? invite.error}</Alert>}
          <div className="grid grid-cols-2 gap-3"><Input label="First name" required value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /><Input label="Last name" required value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></div>
          <Input label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Select label="Role" value={f.role} options={roleOptions} onChange={(e) => setF({ ...f, role: e.target.value })} />
          <Input label="Initial password" type="password" required autoComplete="new-password" hint="Share it with the member securely; they can change it after signing in." value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </div>
      </Modal>
    </div>
  );
}

const PERM_LABEL: Record<string, string> = {
  "read:portal_booking": "View catalogue, holds, bookings and clients", "create:portal_booking": "Create bookings and holds", "update:portal_booking": "Edit, cancel, resubmit and amend bookings",
  "read:portal_finance": "View wallet, ledger, settlements and payments", "create:portal_finance": "Top up wallet and upload payment proofs", "update:portal_finance": "Pay bookings",
  "read:portal_team": "View team and roles", "create:portal_team": "Invite members and create roles", "update:portal_team": "Change roles, deactivate members, edit roles",
  "update:portal_account": "Manage agency profile and KYC documents", "create:portal_traveller": "Edit, archive and restore clients; add traveller details and documents", "delete:portal_traveller": "Permanently delete archived clients",
};

function RolesSection({ roles, onEdit, onChanged }: { roles: AgencyRoles | undefined; onEdit: (r: Partial<AgencyRole>) => void; onChanged: () => void }) {
  const canEdit = useCan("create:portal_team");
  const del = useAction((id: string) => portal.send("DELETE", `team/roles/${id}`).then(() => true as const), { success: "Role deleted" });
  const columns: Column<AgencyRole>[] = [
    { key: "name", header: "Role", render: (r) => <div><p className="font-medium text-neutral-900">{r.name}{r.builtIn && <span className="ml-2 text-xs text-neutral-400">built-in</span>}</p>{r.description && <p className="text-xs text-neutral-500">{r.description}</p>}</div> },
    { key: "perms", header: "Access", render: (r) => <span className="text-xs text-neutral-600">{r.permissions.length} permission{r.permissions.length === 1 ? "" : "s"}</span> },
    { key: "members", header: "Members", render: (r) => r.members },
    { key: "act", header: "", render: (r) => <div className="flex gap-2"><Btn size="sm" variant="outline" onClick={() => onEdit(r)}>{r.builtIn || !canEdit ? "View" : "Edit"}</Btn>{!r.builtIn && canEdit && <Btn size="sm" variant="ghost" disabled={r.members > 0 || del.pending} title={r.members > 0 ? "Reassign members first" : undefined} onClick={async () => { if (await del.run(r.id)) onChanged(); }}>Delete</Btn>}</div> },
  ];
  return (
    <div className="mt-10">
      <PageHeader title="Roles" subtitle="Each role grants a set of permissions. Built-in roles are fixed; create your own for finer control." action={canEdit ? <Btn onClick={() => onEdit({ name: "", description: "", permissions: ["read:portal_booking"] })}>New role</Btn> : undefined} />
      {del.error && <div className="mb-3"><Alert variant="error" onClose={del.clearError}>{del.error}</Alert></div>}
      <DataTable columns={columns} rows={roles?.roles ?? []} loading={!roles} empty="No roles" />
    </div>
  );
}

function RoleEditor({ role, catalogue, onClose, onSaved }: { role: Partial<AgencyRole>; catalogue: string[]; onClose: () => void; onSaved: () => void }) {
  const canEdit = useCan("create:portal_team") && !role.builtIn;
  const save = useAction((body: unknown) => (role.id ? portal.send("PATCH", `team/roles/${role.id}`, body) : portal.send("POST", "team/roles", body)).then(() => true as const), { success: "Role saved" });
  const [name, setName] = useState(role.name ?? "");
  const [description, setDescription] = useState(role.description ?? "");
  const [perms, setPerms] = useState<string[]>(role.permissions ?? []);
  const toggle = (p: string) => setPerms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  return (
    <Modal open wide onClose={onClose} title={role.id ? (canEdit ? `Edit ${role.name}` : role.name ?? "Role") : "New role"}
      footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>{canEdit ? "Cancel" : "Close"}</Btn>{canEdit && <Btn loading={save.pending} disabled={name.trim().length < 2 || perms.length === 0} onClick={async () => { if (await save.run({ name: name.trim(), description: description.trim() || undefined, permissions: perms })) onSaved(); }}>Save role</Btn>}</div>}>
      <div className="space-y-3">
        {save.error && <Alert variant="error">{save.error}</Alert>}
        <Input label="Role name" value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} />
        <Input label="Description (optional)" value={description} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} />
        <fieldset className="space-y-1.5"><legend className="mb-1 text-sm font-medium text-neutral-700">Permissions</legend>
          {catalogue.map((p) => <label key={p} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={perms.includes(p)} disabled={!canEdit} onChange={() => toggle(p)} /><span>{PERM_LABEL[p] ?? p}<span className="ml-1 font-mono text-xs text-neutral-400">{p}</span></span></label>)}
        </fieldset>
      </div>
    </Modal>
  );
}
