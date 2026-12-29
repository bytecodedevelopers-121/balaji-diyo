import { useEffect } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { EmailDeliveries } from "@/components/email-template/EmailDeliveries";
import { EmailSetupAlerts } from "@/components/email-template/EmailSetupAlerts";
import { useEmailTemplates } from "@/hooks/queries/useEmailTemplates";
import { usePermission } from "@/hooks/usePermission";
import { COMPANY_INFO } from "@/constants";
import { PATHS } from "@/constants/PATHS";
import type { EmailTemplateSummary } from "@/types/email-template";

export default function EmailTemplatesPage() {
  const canUpdate = usePermission("update:email_template");
  const { data, isLoading, isError } = useEmailTemplates();
  const templates = data?.data ?? [];

  useEffect(() => {
    document.title = `Email Templates | ${COMPANY_INFO.name} Admin`;
  }, []);

  const columns: DataTableColumn<EmailTemplateSummary>[] = [
    {
      key: "name",
      header: "Email",
      render: (t) => (
        <div>
          <Link to={PATHS.EMAIL_TEMPLATE_EDIT(t.key)} className="font-medium text-gray-900 hover:underline">
            {t.name}
          </Link>
          <p className="text-xs text-gray-500">{t.description}</p>
        </div>
      ),
    },
    {
      key: "recipients",
      header: "Recipients",
      render: (t) => {
        const list = t.recipients.length ? t.recipients : t.setup.fallbackRecipients;
        return list.length ? <span className="break-all text-xs text-gray-600">{list.join(", ")}</span> : <Badge label="None" variant="red" size="sm" />;
      },
    },
    { key: "isActive", header: "Status", render: (t) => <Badge label={t.isActive ? "On" : "Off"} variant={t.isActive ? "green" : "gray"} size="sm" /> },
    {
      key: "actions",
      header: "Actions",
      render: (t) => (
        <Link to={PATHS.EMAIL_TEMPLATE_EDIT(t.key)} className="text-sm font-medium text-indigo-600 hover:underline">
          {canUpdate ? "Edit" : "View"}
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Email Templates" />
      {isError && <Alert variant="error" message="Failed to load email templates." />}
      {templates[0] && <EmailSetupAlerts template={templates[0]} />}
      <PageCard padding="sm">
        <DataTable columns={columns} data={templates} isLoading={isLoading} emptyMessage="No email templates." />
      </PageCard>
      <EmailDeliveries names={Object.fromEntries(templates.map((t) => [t.key, t.name]))} />
    </div>
  );
}
