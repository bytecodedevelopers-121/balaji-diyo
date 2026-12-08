"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { portal, useAction, useQuery } from "../lib/api";
import { Alert, Centered, Input, PageHeader, Spinner } from "./ui";
import { FormPage, Section } from "./FormPage";
import { useCan, usePortalUser } from "./session";
import type { AgencyRole, AgencyRoles } from "../types";

const BACK = "/b2b/roles";

const PERM_LABEL: Record<string, string> = {
  "read:portal_booking": "View catalogue, seat holds, bookings and clients", "create:portal_booking": "Create bookings and seat holds", "update:portal_booking": "Edit, cancel, resubmit and amend bookings",
  "read:portal_finance": "View wallet, ledger, settlements and payments", "create:portal_finance": "Top up wallet and upload payment proofs", "update:portal_finance": "Pay bookings",
  "read:portal_team": "View team and roles", "create:portal_team": "Invite members and create roles", "update:portal_team": "Change roles, deactivate members, edit roles",
  "read:portal_audit": "View the audit log of every user in the agency (everyone can view their own)",
  "update:portal_account": "Manage agency profile and KYC documents", "create:portal_traveller": "Edit, archive and restore clients; add traveller details and documents", "delete:portal_traveller": "Permanently delete archived clients",
};


export function RoleFormView({ mode }: { mode: "create" | "edit" }) {
  const user = usePortalUser();
  const allowed = useCan("read:portal_team") && user.b2bPartnerStatus === "ACTIVE";
  const roles = useQuery<AgencyRoles>(allowed ? "team-roles" : null, () => portal.get("team/roles"));
  const { id } = useParams<{ id: string }>();
  if (!allowed) return <><PageHeader title="Role" /><Alert variant="warning">Only an active agency admin can manage roles.</Alert></>;
  if (roles.error) return <Alert variant="error">{roles.error}</Alert>;
  if (!roles.data) return <Centered><Spinner /></Centered>;
  if (mode === "create") return <Editor catalogue={roles.data.catalogue} />;
  const role = roles.data.roles.find((r) => r.id === id);
  return role ? <Editor role={role} catalogue={roles.data.catalogue} /> : <Alert variant="error">Role not found.</Alert>;
}

function Editor({ role, catalogue }: { role?: AgencyRole; catalogue: string[] }) {
  const router = useRouter();
  const canEdit = useCan("create:portal_team") && !role?.builtIn;
  const save = useAction((body: unknown) => (role ? portal.send("PATCH", `team/roles/${role.id}`, body) : portal.send("POST", "team/roles", body)).then(() => true as const), { success: "Role saved" });
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [perms, setPerms] = useState<string[]>(role?.permissions ?? ["read:portal_booking"]);
  const [error, setError] = useState<string | null>(null);
  const toggle = (p: string) => setPerms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError("Give the role a name.");
    if (perms.length === 0) return setError("Select at least one permission.");
    if (await save.run({ name: name.trim(), description: description.trim() || undefined, permissions: perms })) router.push(BACK);
  };
  return (
    <FormPage title={role ? (canEdit ? `Edit ${role.name}` : role.name) : "New role"} subtitle={role?.builtIn ? "Built-in roles are fixed and can't be edited." : "Choose what people with this role can do."}
      crumbs={[{ label: "Roles", href: BACK }, { label: role ? role.name : "New" }]}
      error={error ?? save.error} canWrite={canEdit} backHref={BACK} saveLabel="Save role" saving={save.pending} onSave={submit}>
      <Section title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Role name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </Section>
      <Section title="Permissions" hint={`${perms.length} selected`}>
        <div className="grid gap-3 lg:grid-cols-2">
          {catalogue.map((p) => (
            <label key={p} className="flex items-start gap-2.5 rounded-xl border border-(--b2b-hairline) p-3 text-sm has-[:checked]:border-(--b2b-accent) has-[:checked]:bg-(--b2b-accent)/5">
              <input type="checkbox" className="mt-0.5" checked={perms.includes(p)} onChange={() => toggle(p)} />
              <span><span className="text-neutral-900">{PERM_LABEL[p] ?? p}</span><span className="mt-0.5 block font-mono text-xs text-neutral-400">{p}</span></span>
            </label>
          ))}
        </div>
      </Section>
    </FormPage>
  );
}
