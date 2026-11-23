/** The operator's details printed on documents. Set NEXT_PUBLIC_COMPANY_* to override the template placeholders. */
export const COMPANY = {
  name: process.env.NEXT_PUBLIC_COMPANY_NAME ?? "Your Company",
  email: process.env.NEXT_PUBLIC_COMPANY_EMAIL ?? "info@example.com",
  phone: process.env.NEXT_PUBLIC_COMPANY_PHONE ?? "",
  address: process.env.NEXT_PUBLIC_COMPANY_ADDRESS ?? "",
  emergency: process.env.NEXT_PUBLIC_COMPANY_EMERGENCY ?? "",
};
