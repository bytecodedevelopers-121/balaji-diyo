"use client";

import Link from "next/link";
import { portal, useAction, useQuery } from "../lib/api";
import { ROLE_LABELS, formatDate } from "../lib/format";
import { RoleBadge } from "./badges";
import { Alert, Badge, Btn, DataTable, PageHeader, type Column } from "./ui";
import { useCan, usePortalUser } from "./session";
import type { AgencyRole, AgencyRoles, B2BUserRole, MyPartner, TeamUser } from "../types";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as B2BUserRole[]).map((v) => ({ value: v, label: ROLE_LABELS[v] }));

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
  const update = useAction((id: string, body: { b2bRole?: B2BUserRole; roleId?: string; isActive?: boolean; seeAllBookings?: boolean | null }) => portal.send<TeamUser>("PATCH", `team/${id}`, body), { success: "User updated" });

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Users" />
        <Alert variant="warning">{me.data && me.data.status !== "ACTIVE" ? "User management is available once your agency account is active." : "Only an agency admin can manage users."}</Alert>
      </>
    );
  }

  const change = async (id: string, body: { b2bRole?: B2BUserRole; roleId?: string; isActive?: boolean; seeAllBookings?: boolean | null }) => { if (await update.run(id, body)) team.reload(); };

  const columns: Column<TeamUser>[] = [
    { key: "name", header: "Name", render: (u) => <div><p className="font-medium text-neutral-900">{[u.firstName, u.lastName].filter(Boolean).join(" ") || "—"}{u.id === user.userId && <span className="ml-2 text-xs text-neutral-400">(you)</span>}</p><p className="text-xs text-neutral-500">{u.email}</p></div> },
    { key: "role", header: "Role", render: (u) => <div className="flex items-center gap-2">{u.role?.b2bPartnerId ? <Badge label={u.role.name} color="indigo" /> : <RoleBadge role={u.b2bRole} />}<select aria-label={`Change role for ${u.email}`} className="rounded-md border border-neutral-300 px-1.5 py-1 text-xs" value={roleValue(u)} disabled={update.pending} onChange={(e) => change(u.id, roleBody(e.target.value))}>{roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div> },
    { key: "status", header: "Status", render: (u) => <Badge label={u.isActive ? "Active" : "Disabled"} color={u.isActive ? "green" : "gray"} /> },
    { key: "last", header: "Last login", render: (u) => <span className="text-neutral-600">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "Never"}</span> },
    { key: "act", header: "", render: (u) => <Btn variant={u.isActive ? "outline" : "secondary"} size="sm" disabled={update.pending} onClick={() => change(u.id, { isActive: !u.isActive })}>{u.isActive ? "Deactivate" : "Activate"}</Btn> },
  ];

  return (
    <div>
      <PageHeader title="Users" subtitle="People who can sign in to your agency account. Roles control what each person can do." action={<Link href="/b2b/team/invite" className="inline-flex items-center rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)">Invite user</Link>} />
      {(update.error || team.error) && <div className="mb-4"><Alert variant="error" onClose={update.clearError}>{update.error ?? team.error}</Alert></div>}
      <DataTable columns={columns} rows={team.data ?? []} loading={team.loading} empty="No users yet" />
    </div>
  );
}

export function RolesView() {
  const user = usePortalUser();
  const isAdmin = useCan("read:portal_team") && user.b2bPartnerStatus === "ACTIVE";
  const roles = useQuery<AgencyRoles>(isAdmin ? "team-roles" : null, () => portal.get("team/roles"));
  if (!isAdmin) return <><PageHeader title="Roles" /><Alert variant="warning">Only an active agency admin can manage roles.</Alert></>;
  return (
    <div>
      <RolesSection roles={roles.data} onChanged={roles.reload} />
    </div>
  );
}

function RolesSection({ roles, onChanged }: { roles: AgencyRoles | undefined; onChanged: () => void }) {
  const canEdit = useCan("create:portal_team");
  const del = useAction((id: string) => portal.send("DELETE", `team/roles/${id}`).then(() => true as const), { success: "Role deleted" });
  const columns: Column<AgencyRole>[] = [
    { key: "name", header: "Role", render: (r) => <div><p className="font-medium text-neutral-900">{r.name}{r.builtIn && <span className="ml-2 text-xs text-neutral-400">built-in</span>}</p>{r.description && <p className="text-xs text-neutral-500">{r.description}</p>}</div> },
    { key: "perms", header: "Access", render: (r) => <span className="text-xs text-neutral-600">{r.permissions.length} permission{r.permissions.length === 1 ? "" : "s"}</span> },
    { key: "members", header: "Members", render: (r) => r.members },
    { key: "act", header: "", render: (r) => <div className="flex gap-2"><Link href={`/b2b/roles/${r.id}`} className="inline-flex items-center rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50">{r.builtIn || !canEdit ? "View" : "Edit"}</Link>{!r.builtIn && canEdit && <Btn size="sm" variant="ghost" disabled={r.members > 0 || del.pending} title={r.members > 0 ? "Reassign members first" : undefined} onClick={async () => { if (await del.run(r.id)) onChanged(); }}>Delete</Btn>}</div> },
  ];
  return (
    <div>
      <PageHeader title="Roles" subtitle="Each role grants a set of permissions. Built-in roles are fixed; create your own for finer control." action={canEdit ? <Link href="/b2b/roles/create" className="inline-flex items-center rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)">New role</Link> : undefined} />
      {del.error && <div className="mb-3"><Alert variant="error" onClose={del.clearError}>{del.error}</Alert></div>}
      <DataTable columns={columns} rows={roles?.roles ?? []} loading={!roles} empty="No roles" />
    </div>
  );
}
