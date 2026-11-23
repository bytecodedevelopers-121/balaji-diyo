"use client";

import { useState } from "react";
import { Alert, Btn, Modal } from "./ui";

/** Shows a one-time secret. It can't be dismissed by accident: closing requires ticking "I've stored it". */
export function SecretOnceModal({ title, label, secret, onClose }: { title: string; label: string; secret: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <Modal open onClose={() => saved && onClose()} title={title} wide footer={<div className="flex justify-end"><Btn onClick={onClose} disabled={!saved}>Done</Btn></div>}>
      <div className="space-y-3">
        <Alert variant="warning" title="Copy it now">This value is shown only once and can&apos;t be retrieved later. If you lose it you&apos;ll need to create or rotate it again.</Alert>
        <p className="text-sm font-medium text-neutral-700">{label}</p>
        <div className="flex items-stretch gap-2">
          <code data-testid="one-time-secret" className="block flex-1 break-all rounded-lg bg-neutral-900 px-3 py-2 text-xs text-green-300">{secret}</code>
          <Btn variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(secret).catch(() => undefined); setCopied(true); }}>{copied ? "Copied" : "Copy"}</Btn>
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I&apos;ve stored it somewhere safe</label>
      </div>
    </Modal>
  );
}
