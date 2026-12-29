import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import type { Editor } from "@tiptap/react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { FormField } from "@/components/form/FormField";
import { RichTextEditor } from "@/components/form/RichTextEditor";
import { EmailSetupAlerts } from "@/components/email-template/EmailSetupAlerts";
import {
  useEmailPreview,
  useEmailTemplate,
  useResetEmailTemplate,
  useSendTestEmail,
  useUpdateEmailTemplate,
} from "@/hooks/queries/useEmailTemplates";
import { usePermission } from "@/hooks/usePermission";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { COMPANY_INFO } from "@/constants";
import { PATHS } from "@/constants/PATHS";
import type { EmailContent, EmailTemplate } from "@/types/email-template";

type LineField = "subject" | "heading" | "buttonLabel";

const parseRecipients = (text: string) => [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function EmailTemplateForm({ template }: { template: EmailTemplate }) {
  const canUpdate = usePermission("update:email_template");
  const { key } = template;
  const [content, setContent] = useState<EmailContent>({
    subject: template.subject,
    heading: template.heading,
    bodyHtml: template.bodyHtml,
    buttonLabel: template.buttonLabel,
  });
  const [recipients, setRecipients] = useState(template.recipients.join("\n"));
  const [isActive, setIsActive] = useState(template.isActive);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Where "Insert" puts a placeholder: the field the cursor was last in, or the message.
  const editor = useRef<Editor | null>(null);
  const lastInput = useRef<{ field: LineField; el: HTMLInputElement } | null>(null);

  const onEditorReady = useCallback((e: Editor) => {
    editor.current = e;
  }, []);

  const update = useUpdateEmailTemplate(key);
  const reset = useResetEmailTemplate(key);
  const test = useSendTestEmail(key);
  const settled = useDebounced(content, 600);
  const isComplete = Object.values(settled).every((v) => v.trim());
  const preview = useEmailPreview(key, settled, isComplete);

  const setLine = (field: LineField, value: string) => setContent((c) => ({ ...c, [field]: value }));
  const line = (field: LineField, label: string, maxLength: number) => (
    <Input
      label={label}
      required
      maxLength={maxLength}
      disabled={!canUpdate}
      value={content[field]}
      onChange={(e) => setLine(field, e.target.value)}
      onFocus={(e) => {
        lastInput.current = { field, el: e.currentTarget };
      }}
    />
  );

  const insert = (name: string) => {
    const text = `{{${name}}}`;
    const target = lastInput.current;
    if (!target) {
      editor.current?.chain().focus().insertContent(text).run();
      return;
    }
    const { field, el } = target;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    setLine(field, el.value.slice(0, start) + text + el.value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  };

  const onError = (err: unknown) => setError(getDetailedErrorMessage(err));

  const save = () => {
    setError(null);
    update.mutate({ ...content, recipients: parseRecipients(recipients), isActive, version: template.version }, { onError });
  };

  const { fallbackRecipients } = template.setup;

  return (
    <div className="space-y-6">
      <EmailSetupAlerts template={template} />
      {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <PageCard className="space-y-5">
            <Checkbox
              id="email-active"
              label="Send this email"
              checked={isActive}
              disabled={!canUpdate}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <Textarea
              label="Recipients"
              rows={3}
              disabled={!canUpdate}
              value={recipients}
              placeholder={fallbackRecipients.join("\n")}
              onChange={(e) => setRecipients(e.target.value)}
              hint={
                fallbackRecipients.length
                  ? `One address per line, up to 20. Leave empty to use the server default: ${fallbackRecipients.join(", ")}`
                  : "One address per line, up to 20."
              }
            />
          </PageCard>

          <PageCard className="space-y-5">
            {canUpdate && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-gray-700">Insert booking details</p>
                <div className="flex flex-wrap gap-1.5">
                  {template.variables.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      title={`{{${v.name}}}, for example: ${v.sample}`}
                      // Keeps the cursor in the field being edited.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insert(v.name)}
                      className="rounded-full border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-gray-500">
                  Click in a field, then choose a detail. It is replaced with the real value when the email is sent.
                </p>
              </div>
            )}
            {line("subject", "Subject", 200)}
            {line("heading", "Heading", 200)}
            <FormField label="Message" required>
              <div
                onFocus={() => {
                  lastInput.current = null;
                }}
              >
                <RichTextEditor
                  value={content.bodyHtml}
                  onChange={(bodyHtml) => setContent((c) => ({ ...c, bodyHtml }))}
                  onEditorReady={onEditorReady}
                  disabled={!canUpdate}
                />
              </div>
            </FormField>
            {line("buttonLabel", "Button label", 60)}
          </PageCard>

          {canUpdate && (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} isLoading={update.isPending}>
                Save changes
              </Button>
              <Button
                variant="outline"
                isLoading={test.isPending}
                onClick={() => {
                  setError(null);
                  test.mutate(content, { onError });
                }}
              >
                Send test to me
              </Button>
              {template.version > 0 && (
                <Button variant="ghost" onClick={() => setConfirmReset(true)}>
                  Restore default wording
                </Button>
              )}
            </div>
          )}
          {template.updatedAt && (
            <p className="text-xs text-gray-500">
              Last saved {new Date(template.updatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
              {template.updatedBy && ` by ${template.updatedBy}`}
            </p>
          )}
        </div>

        <PageCard padding="sm" className="self-start xl:sticky xl:top-4">
          <h2 className="text-base font-semibold text-gray-900">Preview</h2>
          <p className="mb-3 text-xs text-gray-500">Shown with sample booking details.</p>
          {!isComplete ? (
            <Alert variant="info" message="Fill in every field to see the preview." />
          ) : preview.isError ? (
            <Alert variant="error" message={getDetailedErrorMessage(preview.error)} />
          ) : preview.data ? (
            <>
              <p className="mb-3 break-words rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-500">Subject: </span>
                {preview.data.data.subject}
              </p>
              {/* sandbox="" blocks scripts, forms and navigation inside the email. */}
              <iframe title="Email preview" sandbox="" srcDoc={preview.data.data.html} className="h-[720px] w-full rounded-lg border border-gray-200" />
            </>
          ) : (
            <Spinner />
          )}
        </PageCard>
      </div>

      <ConfirmDialog
        isOpen={confirmReset}
        title="Restore default wording"
        message="This replaces the subject, heading, message and button label with the original text. Recipients stay the same."
        onConfirm={() => {
          setError(null);
          reset.mutate(template.version, { onError, onSettled: () => setConfirmReset(false) });
        }}
        onCancel={() => setConfirmReset(false)}
        isLoading={reset.isPending}
      />
    </div>
  );
}

export default function EmailTemplateEditPage() {
  const { key = "" } = useParams();
  const { data, isError, isFetchedAfterMount } = useEmailTemplate(key);
  const template = data?.data;

  useEffect(() => {
    document.title = `${template?.name ?? "Email Template"} | ${COMPANY_INFO.name} Admin`;
  }, [template?.name]);

  return (
    <div>
      <PageHeader
        title={template?.name ?? "Email Template"}
        backHref={PATHS.EMAIL_TEMPLATES}
        breadcrumbs={[{ label: "Email Templates", href: PATHS.EMAIL_TEMPLATES }]}
      />
      {isError && <Alert variant="error" message="Failed to load this email template." />}
      {/* Remounted per saved version, so the form always starts from what the server stored. */}
      {template && isFetchedAfterMount ? <EmailTemplateForm key={`${template.key}-${template.version}`} template={template} /> : !isError && <Spinner />}
    </div>
  );
}
