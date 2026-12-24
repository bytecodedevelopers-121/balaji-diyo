"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CHANGE_PASSWORD_PATH, errorMessage, portal } from "../lib/api";
import { safeNext } from "../lib/safe-next";
import { Alert, Btn, Card, Input } from "./ui";

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const { data } = await portal.login(email.trim(), password);
      const next = safeNext(params.get("next"));
      // First sign-in with a temporary password: choose a real one before anything else.
      router.replace(data.user.mustChangePassword ? `${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(next)}` : next);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <div className="mb-6 text-center">
        <Image src="/design/logo.png" alt="" width={56} height={56} className="mx-auto mb-3" />
        <h1 className="text-xl font-bold text-neutral-900">Partner sign in</h1>
        <p className="mt-1 text-sm text-neutral-500">For partner agencies and Balaji Diyo staff.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        <Input id="email" type="email" label="Email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input id="password" type="password" label="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Btn type="submit" loading={loading} disabled={!email || !password} className="w-full">Sign in</Btn>
        <p className="text-center text-xs text-neutral-500">New agency admin? Use the login email and temporary password from your welcome email. Forgot your password? Ask your agency admin or our team for a reset link.</p>
      </form>
    </Card>
  );
}
