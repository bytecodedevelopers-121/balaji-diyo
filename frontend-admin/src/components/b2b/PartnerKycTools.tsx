import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { AdminButton } from "@/components/b2b/admin-kit";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { useUpdateKycDocument, useUploadKycDocuments } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { KYC_ACCEPT, KYC_MAX_BYTES, docTypeLabel } from "@/components/b2b/b2b-helpers";
import type { KycDocument } from "@/types/b2b";

const MAX_FILES = 5;
const TYPE_MAX = 100;
const TYPE_PLACEHOLDER = "e.g. Business registration, PAN certificate";

const fileProblem = (f: File): string | null => {
  if (!KYC_ACCEPT.split(",").includes(f.type)) return `${f.name}: only PDF, JPG, PNG or WebP files are allowed.`;
  if (f.size > KYC_MAX_BYTES) return `${f.name}: file is larger than 10 MB.`;
  return null;
};

interface Row { key: number; docType: string; file: File | null }
let nextKey = 1;
const newRow = (): Row => ({ key: nextKey++, docType: "", file: null });

/** Staff upload of KYC documents on an agency's behalf. Visible to the agency's admin in their portal as soon as it is saved. */
export function KycUploadForm({ partnerId }: { partnerId: string }) {
  const upload = useUploadKycDocuments(partnerId);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [error, setError] = useState<string | null>(null);

  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const submit = () => {
    setError(null);
    const items = rows.filter((r) => r.file).map((r) => ({ docType: r.docType.trim(), file: r.file as File }));
    if (items.length === 0) return setError("Choose at least one file.");
    if (items.some((i) => !i.docType)) return setError("Enter a document type for each file.");
    const problem = items.map((i) => fileProblem(i.file)).find(Boolean);
    if (problem) return setError(problem);
    upload.mutate(items, { onSuccess: () => setRows([newRow()]), onError: (e) => setError(getDetailedErrorMessage(e)) });
  };

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-semibold text-slate-900">Upload on the agency's behalf</h3>
      {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}
      {rows.map((r) => (
        <div key={r.key} className="grid items-end gap-3 sm:grid-cols-[14rem_1fr_auto]">
          <Input label="Document type" value={r.docType} maxLength={TYPE_MAX} placeholder={TYPE_PLACEHOLDER} onChange={(e) => patch(r.key, { docType: e.target.value })} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">File</label>
            <input type="file" accept={KYC_ACCEPT} className="block w-full rounded-lg border border-slate-200 text-sm text-slate-600 shadow-xs file:mr-3 file:border-0 file:border-r file:border-slate-200 file:bg-slate-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-slate-700 hover:file:bg-slate-100" onChange={(e) => patch(r.key, { file: e.target.files?.[0] ?? null })} />
          </div>
          {rows.length > 1 && <AdminButton variant="ghost" size="sm" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remove</AdminButton>}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {rows.length < MAX_FILES && <AdminButton variant="secondary" size="sm" onClick={() => setRows((rs) => [...rs, newRow()])}>+ Add another</AdminButton>}
        <AdminButton size="sm" isLoading={upload.isPending} onClick={submit}>Upload</AdminButton>
      </div>
      <p className="text-xs text-gray-500">PDF, JPG, PNG or WebP, up to 10 MB each. Uploaded documents start unverified.</p>
    </div>
  );
}

/** Change a document's type and/or replace its file. */
export function KycEditDialog({ partnerId, doc, onClose }: { partnerId: string; doc: KycDocument; onClose: () => void }) {
  const update = useUpdateKycDocument(partnerId);
  const current = docTypeLabel(doc.docType);
  const [docType, setDocType] = useState(current);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setError(null);
    if (file) {
      const problem = fileProblem(file);
      if (problem) return setError(problem);
    }
    const nextType = docType.trim();
    if (!nextType) return setError("Enter a document type.");
    const typeChanged = nextType !== current;
    if (!file && !typeChanged) return setError("Change the type or choose a replacement file.");
    update.mutate(
      { docId: doc.id, ...(typeChanged ? { docType: nextType } : {}), ...(file ? { file } : {}) },
      { onSuccess: onClose, onError: (e) => setError(getDetailedErrorMessage(e)) },
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Edit document"
      size="sm"
      footer={<div className="flex justify-end gap-2"><AdminButton variant="secondary" onClick={onClose}>Cancel</AdminButton><AdminButton isLoading={update.isPending} onClick={save}>Save</AdminButton></div>}
    >
      <div className="space-y-4">
        {error && <Alert variant="error" message={error} />}
        <p className="text-sm text-gray-600">Current file: <span className="font-medium">{doc.fileName ?? "document"}</span></p>
        <Input label="Document type" value={docType} maxLength={TYPE_MAX} placeholder={TYPE_PLACEHOLDER} onChange={(e) => setDocType(e.target.value)} />
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Replace file (optional)</label>
          <input type="file" accept={KYC_ACCEPT} className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <p className="mt-1.5 text-xs text-gray-500">Replacing the file clears its verified status; verify it again afterwards.</p>
        </div>
      </div>
    </Modal>
  );
}
