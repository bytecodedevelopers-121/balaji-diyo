import { Alert } from "@/components/ui/Alert";
import type { EmailTemplateSummary } from "@/types/email-template";

interface EmailSetupAlertsProps {
  template: Pick<EmailTemplateSummary, "setup" | "recipients" | "isActive">;
}

/** Anything on the server or in the settings that stops this email from arriving. */
export function EmailSetupAlerts({ template }: EmailSetupAlertsProps) {
  const { setup, recipients, isActive } = template;
  const nobody = recipients.length === 0 && setup.fallbackRecipients.length === 0;
  return (
    <>
      {!setup.smtpConfigured && (
        <Alert
          variant="warning"
          title="Emails are not being sent"
          message="The server has no SMTP settings. New emails wait in the queue and are dropped after 7 days."
        />
      )}
      {isActive && nobody && (
        <Alert variant="warning" title="No recipients" message="Nobody receives this email until you add at least one address." />
      )}
      {!setup.adminUrlConfigured && (
        <Alert
          variant="warning"
          title="The email has no review button"
          message="Set ADMIN_PANEL_URL on the server so the email can link to the booking."
        />
      )}
    </>
  );
}
