"use client";

import { useState } from "react";
import { portal, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, Card, Input, Modal, PageHeader } from "./ui";
import { SecretOnceModal } from "./SecretOnceModal";
import { useIsPartnerAdmin } from "./session";
import { WEBHOOK_EVENTS, type ApiKeyMeta, type OneTimeKey, type OneTimeSecret, type WebhookDelivery, type WebhookEndpoint, type WebhookEvent } from "../types";

type Reveal = { title: string; label: string; secret: string } | null;
const BASE = "developer";

function ApiKeys({ reveal }: { reveal: (r: Reveal) => void }) {
  const keys = useQuery<ApiKeyMeta[]>("api-keys", () => portal.get(`${BASE}/api-keys`));
  const create = useAction((b: Record<string, unknown>) => portal.send<OneTimeKey>("POST", `${BASE}/api-keys`, b));
  const rotate = useAction((id: string) => portal.send<OneTimeKey>("POST", `${BASE}/api-keys/${id}/rotate`));
  const revoke = useAction((id: string) => portal.send<ApiKeyMeta>("DELETE", `${BASE}/api-keys/${id}`), { success: "API key revoked" });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [rpm, setRpm] = useState("60");
  const [expires, setExpires] = useState("");
  const [confirm, setConfirm] = useState<ApiKeyMeta | null>(null);

  const submit = async () => {
    const r = await create.run({ name: name.trim(), rateLimitRpm: Number(rpm), ...(expires ? { expiresAt: expires } : {}) });
    if (r) { setOpen(false); setName(""); setExpires(""); keys.reload(); reveal({ title: "API key created", label: "Your API key", secret: r.token }); }
  };
  const error = rotate.error ?? revoke.error ?? keys.error;

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><h2 className="font-semibold text-neutral-900">API keys</h2><p className="text-xs text-neutral-500">Send as <code>x-api-key</code> to <code>/api/v1/b2b/…</code> (packages, quotes, bookings — read only).</p></div>
        <Btn onClick={() => { create.clearError(); setOpen(true); }}>Create key</Btn>
      </div>
      {error && <div className="mb-3"><Alert variant="error" onClose={() => { rotate.clearError(); revoke.clearError(); }}>{error}</Alert></div>}
      <ul className="divide-y divide-neutral-100 text-sm">
        {(keys.data ?? []).map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div>
              <p className="font-medium text-neutral-900">{k.name} <Badge label={k.isActive ? "Active" : "Revoked"} color={k.isActive ? "green" : "gray"} /></p>
              <p className="font-mono text-xs text-neutral-500">{k.keyPrefix}… · {k.rateLimitRpm}/min · {k.lastUsedAt ? `used ${formatDate(k.lastUsedAt)}` : "never used"}{k.expiresAt ? ` · expires ${formatDate(k.expiresAt)}` : ""}</p>
            </div>
            {k.isActive && (
              <div className="flex gap-2">
                <Btn variant="outline" size="sm" loading={rotate.pending} onClick={async () => { const r = await rotate.run(k.id); if (r) { keys.reload(); reveal({ title: "API key rotated", label: "Your new API key (the old one no longer works)", secret: r.token }); } }}>Rotate</Btn>
                <Btn variant="danger" size="sm" onClick={() => setConfirm(k)}>Revoke</Btn>
              </div>
            )}
          </li>
        ))}
        {keys.data && keys.data.length === 0 && <li className="py-3 text-neutral-500">No API keys yet.</li>}
      </ul>
      <Modal open={open} onClose={() => setOpen(false)} title="Create API key" footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setOpen(false)}>Cancel</Btn><Btn onClick={submit} loading={create.pending} disabled={!name.trim()}>Create</Btn></div>}>
        <div className="space-y-3">
          {create.error && <Alert variant="error">{create.error}</Alert>}
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Production website" />
          <Input label="Rate limit (requests / minute)" type="number" min={1} max={600} value={rpm} onChange={(e) => setRpm(e.target.value)} />
          <Input label="Expires (optional)" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </div>
      </Modal>
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Revoke API key?" footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setConfirm(null)}>Keep</Btn><Btn variant="danger" loading={revoke.pending} onClick={async () => { if (confirm && (await revoke.run(confirm.id))) { setConfirm(null); keys.reload(); } }}>Revoke</Btn></div>}>
        <p className="text-sm text-neutral-700">&quot;{confirm?.name}&quot; stops working immediately. This can&apos;t be undone.</p>
      </Modal>
    </Card>
  );
}

function Deliveries({ id }: { id: string }) {
  const { data } = useQuery<Page<WebhookDelivery>>(`deliveries:${id}`, () => portal.get(`${BASE}/webhooks/${id}/deliveries`, { perPage: 10 }), { refetchMs: 10_000 });
  const rows = data?.items ?? [];
  return (
    <div className="mt-3 rounded-lg bg-neutral-50 p-3">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Recent deliveries</p>
      {rows.length === 0 ? <p className="text-xs text-neutral-500">None yet.</p> : (
        <ul className="divide-y divide-neutral-200 text-xs">
          {rows.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span className="font-mono text-neutral-800">{d.eventType}</span>
              <span className="flex flex-wrap items-center gap-2 text-neutral-600">
                <Badge label={d.status.toLowerCase()} color={d.status === "DELIVERED" ? "green" : d.status === "FAILED" ? "red" : "yellow"} />
                <span>attempt {d.attemptCount}/{d.maxAttempts}{d.lastResponseCode ? ` · HTTP ${d.lastResponseCode}` : ""}</span>
                {d.status === "PENDING" && d.nextRetryAt && <span>retry {formatDate(d.nextRetryAt)}</span>}
                {d.lastError && d.status !== "DELIVERED" && <span className="max-w-[18rem] truncate text-red-600" title={d.lastError}>{d.lastError}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Webhooks({ reveal }: { reveal: (r: Reveal) => void }) {
  const hooks = useQuery<WebhookEndpoint[]>("webhooks", () => portal.get(`${BASE}/webhooks`), { refetchMs: 15_000 });
  const create = useAction((b: Record<string, unknown>) => portal.send<OneTimeSecret>("POST", `${BASE}/webhooks`, b));
  const update = useAction((id: string, b: Record<string, unknown>) => portal.send<WebhookEndpoint>("PATCH", `${BASE}/webhooks/${id}`, b));
  const del = useAction((id: string) => portal.send<null>("DELETE", `${BASE}/webhooks/${id}`), { success: "Webhook endpoint deleted" });
  const rotate = useAction((id: string) => portal.send<OneTimeSecret>("POST", `${BASE}/webhooks/${id}/rotate-secret`));
  const test = useAction((id: string) => portal.send<{ deliveryId: string }>("POST", `${BASE}/webhooks/${id}/test`), { success: "Test event queued — check the delivery log" });
  const [edit, setEdit] = useState<{ id?: string; url: string; events: WebhookEvent[] } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const save = async () => {
    if (!edit) return;
    if (edit.id) { if (await update.run(edit.id, { url: edit.url, events: edit.events })) { setEdit(null); hooks.reload(); } return; }
    const r = await create.run({ url: edit.url, events: edit.events });
    if (r) { setEdit(null); hooks.reload(); reveal({ title: "Webhook endpoint created", label: "Signing secret — use it to verify the X-B2B-Signature header", secret: r.secret }); }
  };
  const error = update.error ?? del.error ?? rotate.error ?? test.error ?? hooks.error;
  const clear = () => { update.clearError(); del.clearError(); rotate.clearError(); test.clearError(); };

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><h2 className="font-semibold text-neutral-900">Webhook endpoints</h2><p className="text-xs text-neutral-500">Signed with HMAC-SHA256: <code>sha256=HMAC(secret, timestamp + &quot;.&quot; + body)</code>. Failed deliveries retry with exponential backoff.</p></div>
        <Btn onClick={() => { create.clearError(); setEdit({ url: "", events: ["booking.confirmed", "booking.cancelled"] }); }}>Add endpoint</Btn>
      </div>
      {error && <div className="mb-3"><Alert variant="error" onClose={clear}>{error}</Alert></div>}
      <ul className="divide-y divide-neutral-100 text-sm">
        {(hooks.data ?? []).map((w) => (
          <li key={w.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0"><p className="truncate font-medium text-neutral-900">{w.url} <Badge label={w.isActive ? "Active" : "Paused"} color={w.isActive ? "green" : "gray"} /></p><p className="text-xs text-neutral-500">{w.events.join(", ")}</p></div>
              <div className="flex flex-wrap gap-2">
                <Btn variant="ghost" size="sm" onClick={() => setExpanded(expanded === w.id ? null : w.id)}>{expanded === w.id ? "Hide log" : "Delivery log"}</Btn>
                <Btn variant="outline" size="sm" onClick={async () => { if (await test.run(w.id)) setExpanded(w.id); }}>Send test</Btn>
                <Btn variant="outline" size="sm" onClick={async () => { if (await update.run(w.id, { isActive: !w.isActive })) hooks.reload(); }}>{w.isActive ? "Pause" : "Resume"}</Btn>
                <Btn variant="outline" size="sm" onClick={() => { create.clearError(); setEdit({ id: w.id, url: w.url, events: w.events }); }}>Edit</Btn>
                <Btn variant="outline" size="sm" onClick={async () => { const r = await rotate.run(w.id); if (r) reveal({ title: "Signing secret rotated", label: "New signing secret (the old one no longer verifies)", secret: r.secret }); }}>Rotate secret</Btn>
                <Btn variant="danger" size="sm" onClick={async () => { if (await del.run(w.id)) hooks.reload(); }}>Delete</Btn>
              </div>
            </div>
            {expanded === w.id && <Deliveries id={w.id} />}
          </li>
        ))}
        {hooks.data && hooks.data.length === 0 && <li className="py-3 text-neutral-500">No webhook endpoints yet.</li>}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} wide title={edit?.id ? "Edit webhook endpoint" : "Add webhook endpoint"} footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setEdit(null)}>Cancel</Btn><Btn onClick={save} loading={create.pending || update.pending} disabled={!edit || !edit.url || edit.events.length === 0}>Save</Btn></div>}>
        {edit && (
          <div className="space-y-3">
            {(create.error ?? update.error) && <Alert variant="error">{create.error ?? update.error}</Alert>}
            <Input label="Endpoint URL (https)" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="https://example.com/webhooks" />
            <fieldset><legend className="mb-1.5 text-sm font-medium text-neutral-700">Events</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {WEBHOOK_EVENTS.map((ev) => <label key={ev} className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={edit.events.includes(ev)} onChange={() => setEdit({ ...edit, events: edit.events.includes(ev) ? edit.events.filter((x) => x !== ev) : [...edit.events, ev] })} /> <span className="font-mono text-xs">{ev}</span></label>)}
              </div>
            </fieldset>
          </div>
        )}
      </Modal>
    </Card>
  );
}

export function DeveloperView() {
  const isAdmin = useIsPartnerAdmin();
  const [secret, setSecret] = useState<Reveal>(null);
  if (!isAdmin) return <><PageHeader title="Developer" /><Alert variant="warning">Only an agency admin can manage API keys and webhooks.</Alert></>;
  return (
    <div className="space-y-6">
      <PageHeader title="Developer" />
      <ApiKeys reveal={setSecret} />
      <Webhooks reveal={setSecret} />
      {secret && <SecretOnceModal {...secret} onClose={() => setSecret(null)} />}
    </div>
  );
}
