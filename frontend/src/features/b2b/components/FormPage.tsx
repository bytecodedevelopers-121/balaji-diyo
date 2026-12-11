"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, Btn, Card, PageHeader, type Crumb } from "./ui";

/** A titled card holding one group of related fields. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-semibold text-neutral-900">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-neutral-500">{hint}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

/**
 * Full-page create/edit layout: section cards in the main column and a sticky side card with the
 * page's toggles and the Save / Cancel actions.
 */
export function FormPage({ title, subtitle, crumbs, action, extra, error, notice, canWrite = true, backHref, saveLabel, saving, onSave, side, children }: {
  title: string; subtitle?: string; crumbs: Crumb[]; action?: ReactNode; extra?: ReactNode; error?: string | null; notice?: string; canWrite?: boolean;
  backHref: string; saveLabel: string; saving?: boolean; onSave: () => void; side?: ReactNode; children: ReactNode;
}) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} crumbs={crumbs} action={action} />
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}
      {notice && <div className="mb-4"><Alert variant="warning">{notice}</Alert></div>}
      <form onSubmit={(e) => { e.preventDefault(); if (canWrite) onSave(); }}>
        <fieldset disabled={!canWrite} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-6">{children}</div>
          <aside className="space-y-6 xl:sticky xl:top-20 xl:self-start">
            <Card className="space-y-4 p-5">
              <h2 className="font-semibold text-neutral-900">Save</h2>
              {side}
              <div className={`flex flex-col gap-2 ${side ? "border-t border-(--b2b-hairline) pt-4" : ""}`}>
                {canWrite && <Btn type="submit" loading={saving}>{saveLabel}</Btn>}
                <Link href={backHref} className="inline-flex items-center justify-center rounded-[10px] bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200">{canWrite ? "Cancel" : "Back"}</Link>
              </div>
            </Card>
            {extra}
          </aside>
        </fieldset>
      </form>
    </div>
  );
}
