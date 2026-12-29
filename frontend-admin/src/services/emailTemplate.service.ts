import api from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  EmailContent,
  EmailDelivery,
  EmailDeliveryStatus,
  EmailPreview,
  EmailTemplate,
  EmailTemplateSummary,
  UpdateEmailTemplateDto,
} from "@/types/email-template";

export interface EmailDeliveryParams {
  page?: number;
  perPage?: number;
  templateKey?: string;
  status?: EmailDeliveryStatus;
}

export const emailTemplateService = {
  getAll: () => api.get<ApiResponse<EmailTemplateSummary[]>>("/email-templates").then((r) => r.data),

  getByKey: (key: string) => api.get<ApiResponse<EmailTemplate>>(`/email-templates/${key}`).then((r) => r.data),

  update: (key: string, data: UpdateEmailTemplateDto) =>
    api.put<ApiResponse<EmailTemplate>>(`/email-templates/${key}`, data).then((r) => r.data),

  reset: (key: string, version: number) =>
    api.post<ApiResponse<EmailTemplate>>(`/email-templates/${key}/reset`, { version }).then((r) => r.data),

  preview: (key: string, data: EmailContent, signal?: AbortSignal) =>
    api.post<ApiResponse<EmailPreview>>(`/email-templates/${key}/preview`, data, { signal }).then((r) => r.data),

  sendTest: (key: string, data: EmailContent) =>
    api.post<ApiResponse<null>>(`/email-templates/${key}/test`, data).then((r) => r.data),

  getDeliveries: (params?: EmailDeliveryParams) =>
    api.get<ApiResponse<PaginatedResponse<EmailDelivery>>>("/email-templates/deliveries", { params }).then((r) => r.data),

  retryDelivery: (id: string) =>
    api.post<ApiResponse<null>>(`/email-templates/deliveries/${id}/retry`).then((r) => r.data),
};
