import type { PartnerContact } from "@/types/b2b";
import { isValidPhone } from "@/lib/contact-fields";

export const emptyContact = (isPrimary = false): PartnerContact => ({ name: "", designation: "", phone: "", email: "", isPrimary });

/** Returns a message for the first invalid contact, or null. Fully blank rows are ignored by `cleanContacts`. */
export function validateContacts(list: PartnerContact[]): string | null {
  for (const [i, c] of cleanContacts(list).entries()) {
    const n = `Contact ${i + 1}`;
    if (!c.name.trim()) return `${n}: name is required.`;
    if (!c.designation.trim()) return `${n}: position / designation is required.`;
    if (!c.phone?.trim() && !c.email?.trim()) return `${n}: add a phone number or an email.`;
    if (c.phone?.trim() && !isValidPhone(c.phone)) return `${n}: enter a valid phone number.`;
    if (c.email?.trim() && !/^\S+@\S+\.\S+$/.test(c.email.trim())) return `${n}: enter a valid email.`;
  }
  return null;
}

export const cleanContacts = (list: PartnerContact[]): PartnerContact[] =>
  list.filter((c) => c.name.trim() || c.designation.trim() || c.phone?.trim() || c.email?.trim());
