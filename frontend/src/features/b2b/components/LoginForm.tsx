"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorMessage, portal } from "../lib/api";
import { Alert, Btn, Card, Input } from "./ui";

/** Only same-site /b2b paths are honoured as a post-login destination (no open redirects). */
const safeNext = (raw: string | null): string => (raw && /^\/b2b(\/[A-Za-z0-9._~\-/?=&%]*)?$/.test(raw) && !raw.startsWith("//") ? raw : "/b2b");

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
      await portal.login(email.trim(), password);
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <div className="mb-6 text-center">
        <Image src="/images/brand/logo.png" alt="" width={56} height={56} className="mx-auto mb-3" />
        <h1 className="text-xl font-bold text-neutral-900">Partner sign in</h1>
        <p className="mt-1 text-sm text-neutral-500">For travel agencies with a partner account.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        <Input id="email" type="email" label="Email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input id="password" type="password" label="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Btn type="submit" loading={loading} disabled={!email || !password} className="w-full">Sign in</Btn>
      </form>
      <p className="mt-5 text-center text-sm text-neutral-500">New agency? <Link href="/b2b/register" className="font-medium text-primary-600 hover:underline">Apply for a partner account</Link></p>
    </Card>
  );
}
