import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { emailTemplateService, type EmailDeliveryParams } from "@/services/emailTemplate.service";
import type { EmailContent, UpdateEmailTemplateDto } from "@/types/email-template";
import { useSafeMutation } from "@/hooks/useSafeMutation";

export const useEmailTemplates = () =>
  useQuery({ queryKey: queryKeys.emailTemplates.list(), queryFn: emailTemplateService.getAll });

export const useEmailTemplate = (key: string) =>
  useQuery({
    queryKey: queryKeys.emailTemplates.detail(key),
    queryFn: () => emailTemplateService.getByKey(key),
    // A background refetch must not swap the version under an open editor: the stale save has to be refused.
    staleTime: Infinity,
    refetchOnMount: "always",
  });

export const useEmailPreview = (key: string, content: EmailContent, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.emailTemplates.preview(key, content),
    queryFn: ({ signal }) => emailTemplateService.preview(key, content, signal),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 60_000,
  });

export const useEmailDeliveries = (params?: EmailDeliveryParams) =>
  useQuery({
    queryKey: queryKeys.emailTemplates.deliveries(params),
    queryFn: () => emailTemplateService.getDeliveries(params),
  });

export const useUpdateEmailTemplate = (key: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: UpdateEmailTemplateDto) => emailTemplateService.update(key, data),
    onSuccess: (res) => {
      qc.setQueryData(queryKeys.emailTemplates.detail(key), res);
      return qc.invalidateQueries({ queryKey: queryKeys.emailTemplates.list() });
    },
  });
};

export const useResetEmailTemplate = (key: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (version: number) => emailTemplateService.reset(key, version),
    onSuccess: (res) => {
      qc.setQueryData(queryKeys.emailTemplates.detail(key), res);
      return qc.invalidateQueries({ queryKey: queryKeys.emailTemplates.list() });
    },
  });
};

export const useSendTestEmail = (key: string) =>
  useSafeMutation({ mutationFn: (data: EmailContent) => emailTemplateService.sendTest(key, data) });

export const useRetryEmailDelivery = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: emailTemplateService.retryDelivery,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.emailTemplates.deliveries() }),
  });
};
