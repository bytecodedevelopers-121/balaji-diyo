"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { portal, useAction, useQuery } from "../lib/api";
import { ROLE_LABELS } from "../lib/format";
import { Alert, Input, PageHeader, Select } from "./ui";
import { FormPage, Section } from "./FormPage";
import { useCan, usePortalUser } from "./session";
import type { AgencyRoles, B2BUserRole, TeamUser } from "../types";

const BACK = "/b2b/team";
const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as B2BUserRole[]).map((v) => ({ value: `b2b:${v}`, label: ROLE_LABELS[v] }));
const PASSWORD = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);
const roleBody = (v: string) => (v.startsWith("role:") ? { roleId: v.slice(5) } : { b2bRole: v.slice(4) as B2BUserRole });

export function InviteUserView() {
  const router = useRouter();
  const user = usePortalUser();
  const allowed = useCan("create:portal_team") && user.b2bPartnerStatus === "ACTIVE";
  const roles = useQuery<AgencyRoles>(allowed ? "team-roles" : null, () => portal.get("team/roles"));
  const invite = useAction((body: Record<string, unknown>) => portal.send<TeamUser>("POST", "team/invite", body), { success: "User invited" });
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", role: "b2b:BOOKING_AGENT", password: "" });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const roleOptions = [...ROLE_OPTIONS, ...(roles.data?.roles ?? []).filter((r) => !r.builtIn).map((r) => ({ value: `role:${r.id}`, label: `${r.name} (custom)` }))];

  if (!allowed) return <><PageHeader title="Invite user" /><Alert variant="warning">Only an active agency admin can invite users.</Alert></>;

  const submit = async () => {
    setError(null);
    if (!f.firstName.trim() || !f.lastName.trim()) return setError("Enter the user's first and last name.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError("Enter a valid email.");
    if (!PASSWORD(f.password)) return setError("Password must be 8–72 characters with a letter and a digit.");
    if (await invite.run({ email: f.email.trim(), firstName: f.firstName.trim(), lastName: f.lastName.trim(), password: f.password, ...roleBody(f.role) })) router.push(BACK);
  };

  return (
    <FormPage title="Invite user" subtitle="Add someone to your agency account." crumbs={[{ label: "Users", href: BACK }, { label: "Invite" }]}
      error={error ?? invite.error} backHref={BACK} saveLabel="Send invite" saving={invite.pending} onSave={submit}>
      <Section title="Person">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required value={f.firstName} onChange={(e) => set("firstName", e.target.value)} />
          <Input label="Last name" required value={f.lastName} onChange={(e) => set("lastName", e.target.value)} />
          <div className="sm:col-span-2"><Input label="Email" type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
        </div>
      </Section>
      <Section title="Access" hint="The role decides what this user can do. You can change it later from the Users list.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Role" value={f.role} options={roleOptions} onChange={(e) => set("role", e.target.value)} />
          <Input label="Initial password" type="password" required autoComplete="new-password" hint="Share it securely; they can change it after signing in." value={f.password} onChange={(e) => set("password", e.target.value)} />
        </div>
      </Section>
    </FormPage>
  );
}
