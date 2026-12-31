"use client";

import { useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { portal, useAction } from "../lib/api";
import { Alert, Btn, Input } from "./ui";
import { DOC_ACCEPT, DOC_NAME_MAX, MAX_DOC_BYTES } from "./TravellerDocuments";
import type { KycDocument } from "../types";

const fileProblem = (f: File | null): string | undefined => {
  if (!f) return "Choose a file";
  if (!DOC_ACCEPT.split(",").includes(f.type)) return "Use a PDF, JPG, PNG or WebP file";
  return f.size > MAX_DOC_BYTES ? "This file is larger than 10 MB" : undefined;
};

/** Agency admin adds one of the agency's own documents (registration, tax certificate…); staff then verify it. */
export function AgencyDocumentUpload({ onUploaded }: { onUploaded: () => void }) {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  // Remounts the file input, which can't be cleared through props.
  const [formKey, setFormKey] = useState(0);
  const upload = useAction((form: FormData) => portal.upload<KycDocument>("kyc-documents", form), { success: "Document uploaded" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (!name.trim() || !file || fileProblem(file)) return;
    const form = new FormData();
    form.append("docType", name.trim());
    form.append("document", file);
    if (!(await upload.run(form))) return;
    setName(""); setFile(null); setShowErrors(false); setFormKey((k) => k + 1);
    onUploaded();
  };

  return (
    <form noValidate onSubmit={submit} className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
      <h3 className="text-sm font-semibold text-neutral-900">Upload a document</h3>
      {upload.error && <Alert variant="error" onClose={upload.clearError}>{upload.error}</Alert>}
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <Input label="Document name" required maxLength={DOC_NAME_MAX} placeholder="e.g. Business registration, PAN certificate" value={name} disabled={upload.pending} error={showErrors && !name.trim() ? "Enter a document name" : undefined} onChange={(e) => setName(e.target.value)} />
        <Input key={formKey} label="File" type="file" required accept={DOC_ACCEPT} disabled={upload.pending} error={file || showErrors ? fileProblem(file) : undefined} hint="PDF, JPG, PNG or WebP, max 10 MB" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Btn type="submit" size="sm" loading={upload.pending}><Upload className="size-3.5" aria-hidden="true" />Upload</Btn>
        <p className="text-xs text-neutral-500">Our team checks each document. It shows as Pending until then.</p>
      </div>
    </form>
  );
}
