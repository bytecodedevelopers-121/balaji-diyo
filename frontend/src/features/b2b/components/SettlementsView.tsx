"use client";

import { useState } from "react";
import { errorMessage, portal, useQuery } from "../lib/api";
import { Alert, Btn, Card, Centered, Input, PageHeader, Spinner } from "./ui";
import { SettlementReport } from "./SettlementReport";
import type { AccountStatement } from "../types";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export function SettlementsView() {
  const [from, setFrom] = useState(() => iso(daysAgo(30)));
  const [to, setTo] = useState(() => iso(new Date()));
  const { data, error, loading } = useQuery<AccountStatement>(`settlement:${from}:${to}`, () => portal.get("settlements/summary", { from, to }));
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const preset = (days: number) => { setFrom(iso(daysAgo(days))); setTo(iso(new Date())); };
  const exportCsv = async () => {
    setErr(null); setExporting(true);
    try { await portal.download("settlements/export", { from, to }, `statement-${from}_${to}.csv`); } catch (e) { setErr(errorMessage(e)); } finally { setExporting(false); }
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader title="Settlements & statement" action={<>
          <Btn variant="outline" onClick={() => window.print()} disabled={loading || !data}>Print / save as PDF</Btn>
          <Btn variant="outline" onClick={exportCsv} loading={exporting}>Download CSV</Btn>
        </>} />
      </div>
      <Card className="print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <Input label="From" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <Input label="To" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          <div className="flex gap-2 pb-0.5">{[7, 30, 90].map((d) => <Btn key={d} variant="ghost" size="sm" onClick={() => preset(d)}>{d} days</Btn>)}</div>
        </div>
      </Card>
      {err && <Alert variant="error" onClose={() => setErr(null)}>{err}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}
      {error ? null : loading || !data ? <Centered><Spinner /></Centered> : <SettlementReport s={data} />}
    </div>
  );
}
