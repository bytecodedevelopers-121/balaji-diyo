"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Circle } from "lucide-react";
import { toast } from "@/components/ui/Toast/toast";
import { account, errorMessage, portal, useQuery } from "../lib/api";
import { safeNext } from "../lib/safe-next";
import { Alert, Btn, Card, Centered, Input, Spinner } from "./ui";
import type { PortalUser } from "./session";

const RULES: { label: string; test: (p: string) => boolean }[] = [
  { label: "8–72 characters", test: (p) => p.length >= 8 && p.length <= 72 },
  { label: "At least one letter", test: (p) => /[A-Za-z]/.test(p) },
  { label: "At least one digit", test: (p) => /\d/.test(p) },
];

/**
 * First sign-in with a temporary password: the API refuses everything else until the user picks their own password,
 * so this screen sits outside the portal shell. Users who don't need it are sent straight on.
 */
export function ChangeTemporaryPasswordForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const session = useQuery<PortalUser>("session", () => portal.session<PortalUser>());
  const [f, setF] = useState({ current: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const notRequired = session.data && !session.data.mustChangePassword;
  useEffect(() => { if (notRequired) router.replace(next); }, [notRequired, next, router]);

  if (session.error) return <Card className="w-full max-w-md"><Alert variant="error">{session.error}</Alert></Card>;
  if (!session.data || notRequired) return <Centered><Spinner /></Centered>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!f.current) return setError("Enter the temporary password from your email.");
    if (!RULES.every((r) => r.test(f.password))) return setError("New password must be 8–72 characters with a letter and a digit.");
    if (f.password === f.current) return setError("Choose a password different from the temporary one.");
    if (f.password !== f.confirm) return setError("The new passwords don't match.");
    setLoading(true);
    try {
      await account.patch("password", { currentPassword: f.current, newPassword: f.password });
      toast.success("Password set. Welcome to the partner portal.");
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  const signOut = async () => { await portal.logout(); router.replace("/b2b/login"); router.refresh(); };

  return (
    <Card className="w-full max-w-md">
      <div className="mb-6 text-center">
        <Image src="/design/logo.png" alt="" width={48} height={48} className="mx-auto mb-3" />
        <h1 className="text-xl font-bold text-neutral-900">Set your password</h1>
        <p className="mt-1 text-sm text-neutral-500">
          You signed in as <span className="font-medium text-neutral-800">{session.data.email}</span> with a temporary password. Choose your own to continue.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        {/* Hidden username helps password managers save the new password against the right account. */}
        <input type="email" name="username" autoComplete="username" value={session.data.email} readOnly hidden />
        <Input id="current" type="password" label="Temporary password" autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
        <Input id="new" type="password" label="New password" autoComplete="new-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <ul className="-mt-2 space-y-1 text-xs" aria-label="Password requirements">
          {RULES.map((r) => {
            const ok = r.test(f.password);
            return (
              <li key={r.label} className={ok ? "flex items-center gap-1.5 text-green-700" : "flex items-center gap-1.5 text-neutral-500"}>
                {ok ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Circle className="h-3.5 w-3.5" aria-hidden />}{r.label}
              </li>
            );
          })}
        </ul>
        <Input id="confirm" type="password" label="Confirm new password" autoComplete="new-password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })}
          error={f.confirm && f.confirm !== f.password ? "Passwords don't match" : undefined} />
        <Btn type="submit" loading={loading} disabled={!f.current || !f.password || !f.confirm} className="w-full">Set password and continue</Btn>
        <button type="button" onClick={signOut} className="block w-full text-center text-xs text-neutral-500 hover:text-neutral-800 hover:underline">Sign out</button>
      </form>
    </Card>
  );
}
