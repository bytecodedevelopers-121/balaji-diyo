"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorMessage, portal } from "../lib/api";
import { Alert, Btn, Card, Input } from "./ui";

const strong = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null); setLoading(true);
    try { await portal.send("POST", "auth/forgot-password", { email: email.trim() }); setSent(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };

  return (
    <Card className="w-full max-w-md">
      <h1 className="mb-1 text-xl font-bold text-neutral-900">Forgot your password?</h1>
      <p className="mb-5 text-sm text-neutral-500">Enter your partner account email and we&apos;ll send you a link to choose a new one.</p>
      {sent ? (
        <div className="space-y-4">
          <Alert variant="success" title="Check your email">If that address belongs to a partner account, a reset link is on its way. It works once and expires in 1 hour.</Alert>
          <Link href="/b2b/login" className="block text-center text-sm font-medium text-primary-600 hover:underline">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert variant="error">{error}</Alert>}
          <Input type="email" label="Email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Btn type="submit" loading={loading} disabled={!email} className="w-full">Send reset link</Btn>
          <Link href="/b2b/login" className="block text-center text-sm text-neutral-600 hover:underline">Back to sign in</Link>
        </form>
      )}
    </Card>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!strong(password)) return setError("Password must be 8–72 characters with a letter and a digit.");
    if (password !== confirm) return setError("The passwords don't match.");
    setLoading(true);
    try { await portal.send("POST", "auth/reset-password", { token, newPassword: password }); setDone(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };

  if (!token) return <Card className="w-full max-w-md"><Alert variant="error" title="Reset link incomplete">Open the link from your email, or <Link href="/b2b/forgot-password" className="underline">request a new one</Link>.</Alert></Card>;
  return (
    <Card className="w-full max-w-md">
      <h1 className="mb-1 text-xl font-bold text-neutral-900">Choose a new password</h1>
      {done ? (
        <div className="mt-4 space-y-4">
          <Alert variant="success" title="Password updated">You can now sign in with your new password.</Alert>
          <Link href="/b2b/login" className="block text-center text-sm font-medium text-primary-600 hover:underline">Go to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          {error && <Alert variant="error">{error}</Alert>}
          <Input type="password" label="New password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} hint="8–72 characters, with a letter and a digit" />
          <Input type="password" label="Confirm new password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Btn type="submit" loading={loading} disabled={!password || !confirm} className="w-full">Update password</Btn>
        </form>
      )}
    </Card>
  );
}
