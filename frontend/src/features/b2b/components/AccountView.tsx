"use client";

import { useState } from "react";
import { account, useAction, useQuery } from "../lib/api";
import { ROLE_LABELS } from "../lib/format";
import { Alert, Btn, Card, Centered, Input, PageHeader, Spinner } from "./ui";
import { usePortalUser } from "./session";

interface Profile { id: string; email: string; firstName: string; lastName: string }

// Same rule the team invite uses, so a password set here can also be set there.
const strongPassword = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

function ProfileCard({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [first, setFirst] = useState(profile.firstName);
  const [last, setLast] = useState(profile.lastName);
  const [formError, setFormError] = useState<string | null>(null);
  const save = useAction((body: { firstName: string; lastName: string }) => account.patch<Profile>("profile", body), { success: "Profile updated" });
  const dirty = first.trim() !== profile.firstName || last.trim() !== profile.lastName;

  const submit = async () => {
    setFormError(null);
    if (!first.trim() || !last.trim()) return setFormError("Enter your first and last name.");
    if (await save.run({ firstName: first.trim(), lastName: last.trim() })) onSaved();
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold text-neutral-900">Profile</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="First name" value={first} onChange={(e) => setFirst(e.target.value)} required />
        <Input label="Last name" value={last} onChange={(e) => setLast(e.target.value)} required />
        <Input label="Email" value={profile.email} readOnly disabled hint="Your sign-in email. Ask your agency admin or support to change it." />
      </div>
      {(formError ?? save.error) && <div className="mt-4"><Alert variant="error">{formError ?? save.error}</Alert></div>}
      <div className="mt-4 flex justify-end"><Btn onClick={submit} loading={save.pending} disabled={!dirty}>Save changes</Btn></div>
    </Card>
  );
}

function PasswordCard() {
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const change = useAction((body: { currentPassword: string; newPassword: string }) => account.patch<unknown>("password", body), { success: "Password changed" });

  const submit = async () => {
    setFormError(null);
    if (!f.currentPassword) return setFormError("Enter your current password.");
    if (!strongPassword(f.newPassword)) return setFormError("New password must be 8–72 characters with a letter and a digit.");
    if (f.newPassword === f.currentPassword) return setFormError("Choose a password different from the current one.");
    if (f.newPassword !== f.confirm) return setFormError("The new passwords don't match.");
    if (await change.run({ currentPassword: f.currentPassword, newPassword: f.newPassword })) setF({ currentPassword: "", newPassword: "", confirm: "" });
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold text-neutral-900">Change password</h2>
      <p className="mb-4 text-sm text-neutral-500">Use at least 8 characters with a letter and a digit.</p>
      <form className="grid max-w-md gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Input label="Current password" type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required />
        <Input label="New password" type="password" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required />
        {(formError ?? change.error) && <Alert variant="error">{formError ?? change.error}</Alert>}
        <div><Btn type="submit" loading={change.pending}>Change password</Btn></div>
      </form>
    </Card>
  );
}

export function AccountView() {
  const user = usePortalUser();
  const { data, error, loading, reload } = useQuery<Profile>("account-profile", () => account.get<Profile>("profile"));
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !data) return <Alert variant="error">{error ?? "Could not load your profile"}</Alert>;

  return (
    <div className="space-y-6">
      <PageHeader title="My account" subtitle={user.b2bRole ? `Signed in as ${ROLE_LABELS[user.b2bRole]}` : undefined} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ProfileCard key={`${data.firstName}|${data.lastName}`} profile={data} onSaved={reload} />
        <PasswordCard />
      </div>
    </div>
  );
}
