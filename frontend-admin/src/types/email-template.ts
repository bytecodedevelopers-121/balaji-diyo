export interface EmailContent {
  subject: string;
  heading: string;
  bodyHtml: string;
  buttonLabel: string;
}

export interface EmailTemplateSummary extends EmailContent {
  key: string;
  name: string;
  description: string;
  recipients: string[];
  isActive: boolean;
  /** 0 = still the built-in wording. */
  version: number;
  updatedAt: string | null;
  setup: { smtpConfigured: boolean; adminUrlConfigured: boolean; fallbackRecipients: string[] };
}

export interface EmailVariable {
  name: string;
  label: string;
  sample: string;
}

export interface EmailTemplate extends EmailTemplateSummary {
  variables: EmailVariable[];
  updatedBy: string | null;
}

export interface UpdateEmailTemplateDto extends EmailContent {
  recipients: string[];
  isActive: boolean;
  version: number;
}

export interface EmailPreview {
  subject: string;
  html: string;
}

export type EmailDeliveryStatus = "PENDING" | "SENT" | "FAILED";

export interface EmailDelivery {
  id: string;
  templateKey: string;
  recipient: string;
  status: EmailDeliveryStatus;
  attemptCount: number;
  nextAttemptAt: string;
  subject: string | null;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
}
