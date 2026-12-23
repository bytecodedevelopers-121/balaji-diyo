import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { AdminButton } from "@/components/b2b/admin-kit";
import { useUpdatePartnerDetails, useUpdatePartnerUser } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { COUNTRY_NAMES, canonicalCountry, isValidPhone, normalizeWebsite } from "@/lib/contact-fields";
import { toast } from "@/lib/toast";
import type { PartnerDetailsInput } from "@/services/b2b.service";
import type { B2BPartnerProfile, TeamUser } from "@/types/b2b";

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);
const detailsSchema = z.object({
  legalName: z.string().trim().min(2, "Enter the registered business name").max(200),
  tradeName: text(200),
  email: z.string().trim().min(1, "Enter the agency email").email("Enter a valid email address").max(254),
  phone: text(40).refine((v) => v === "" || isValidPhone(v), "Enter a valid phone number, e.g. +977 9801234567"),
  website: text(200).refine((v) => v === "" || normalizeWebsite(v) !== null, "Enter a valid website, e.g. https://agency.com"),
  taxOrRegNumber: text(100),
  country: z.string().trim().min(1, "Enter the country").refine((v) => canonicalCountry(v) !== null, "Choose a country from the list"),
  city: text(100),
  address: text(300),
});
type DetailsValues = z.infer<typeof detailsSchema>;

/** Staff correct an agency's business details. Only changed fields are sent; a cleared optional field is removed. */
export function PartnerDetailsDialog({ partner, onClose }: { partner: B2BPartnerProfile; onClose: () => void }) {
  const update = useUpdatePartnerDetails(partner.id);
  const [error, setError] = useState<string | null>(null);
  const initial: DetailsValues = {
    legalName: partner.legalName, tradeName: partner.tradeName ?? "", email: partner.email, phone: partner.phone ?? "", website: partner.website ?? "",
    taxOrRegNumber: partner.taxOrRegNumber ?? "", country: partner.country, city: partner.city ?? "", address: partner.address ?? "",
  };
  const { register, handleSubmit, formState: { errors, isDirty } } = useForm<DetailsValues>({ resolver: zodResolver(detailsSchema), defaultValues: initial, mode: "onTouched" });

  const save = handleSubmit((v) => {
    const normalized: DetailsValues = { ...v, country: canonicalCountry(v.country) ?? v.country, website: v.website ? normalizeWebsite(v.website) ?? v.website : "" };
    const changes = Object.fromEntries(
      (Object.keys(normalized) as (keyof DetailsValues)[]).filter((k) => normalized[k].trim() !== initial[k].trim()).map((k) => [k, normalized[k].trim()]),
    ) as PartnerDetailsInput;
    if (Object.keys(changes).length === 0) return onClose();
    setError(null);
    update.mutate(changes, {
      onSuccess: () => { toast.success("Agency details updated"); onClose(); },
      onError: (e) => setError(getDetailedErrorMessage(e)),
    });
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Edit agency details"
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <AdminButton variant="secondary" onClick={onClose} disabled={update.isPending}>Cancel</AdminButton>
          <AdminButton isLoading={update.isPending} disabled={!isDirty} onClick={save}>Save changes</AdminButton>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={save}>
        {error && <Alert variant="error" message={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Legal name" required error={errors.legalName?.message} {...register("legalName")} />
          <Input label="Trade name" error={errors.tradeName?.message} {...register("tradeName")} />
          <Input label="Agency email" type="email" required hint="For invoices and account notices. Not a login email." error={errors.email?.message} {...register("email")} />
          <Input label="Phone" type="tel" placeholder="+977 98XXXXXXXX" error={errors.phone?.message} {...register("phone")} />
          <Input label="Website" placeholder="https://agency.com" error={errors.website?.message} {...register("website")} />
          <Input label="Tax / registration no." hint="Must be unique across agencies" error={errors.taxOrRegNumber?.message} {...register("taxOrRegNumber")} />
          <Input label="Country" required list="b2b-edit-countries" error={errors.country?.message} {...register("country")} />
          <Input label="City" error={errors.city?.message} {...register("city")} />
          <div className="sm:col-span-2"><Textarea label="Address" rows={2} error={errors.address?.message} {...register("address")} /></div>
          <datalist id="b2b-edit-countries">{COUNTRY_NAMES.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
      </form>
    </Modal>
  );
}

const userSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name").max(80),
  lastName: z.string().trim().min(1, "Enter a last name").max(80),
  email: z.string().trim().min(1, "Enter the login email").email("Enter a valid email address").max(254),
});
type UserValues = z.infer<typeof userSchema>;

/** Staff correct a portal user's name or login email (e.g. a typo made when the agency was created). */
export function PartnerUserDialog({ partnerId, user, onClose }: { partnerId: string; user: TeamUser; onClose: () => void }) {
  const update = useUpdatePartnerUser(partnerId);
  const [error, setError] = useState<string | null>(null);
  const initial: UserValues = { firstName: user.firstName ?? "", lastName: user.lastName ?? "", email: user.email };
  const { register, handleSubmit, control, formState: { errors, isDirty } } = useForm<UserValues>({ resolver: zodResolver(userSchema), defaultValues: initial, mode: "onTouched" });
  const emailChanged = (useWatch({ control, name: "email" }) ?? "").trim().toLowerCase() !== user.email.toLowerCase();

  const save = handleSubmit((v) => {
    const data = Object.fromEntries((Object.keys(v) as (keyof UserValues)[]).filter((k) => v[k].trim() !== initial[k]).map((k) => [k, v[k].trim()]));
    if (Object.keys(data).length === 0) return onClose();
    setError(null);
    update.mutate({ userId: user.id, data }, {
      onSuccess: () => { toast.success(data.email ? "Login email changed" : "User updated"); onClose(); },
      onError: (e) => setError(getDetailedErrorMessage(e)),
    });
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Edit portal user"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <AdminButton variant="secondary" onClick={onClose} disabled={update.isPending}>Cancel</AdminButton>
          <AdminButton isLoading={update.isPending} disabled={!isDirty} onClick={save}>Save changes</AdminButton>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={save}>
        {error && <Alert variant="error" message={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required error={errors.firstName?.message} {...register("firstName")} />
          <Input label="Last name" required error={errors.lastName?.message} {...register("lastName")} />
        </div>
        <Input label="Login email" type="email" required hint="They sign in with this email. It must not belong to another account." error={errors.email?.message} {...register("email")} />
        {emailChanged && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Their password does not change. If they never received their welcome email, use <b>Reset password</b> after saving to send a link to the new address.
          </p>
        )}
      </form>
    </Modal>
  );
}
