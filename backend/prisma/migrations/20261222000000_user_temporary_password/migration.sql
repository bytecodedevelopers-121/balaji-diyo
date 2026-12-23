-- Agency admins created by staff now receive a system-generated temporary password by email (instead of a
-- set-password link) and must choose their own password at first sign-in. Existing accounts are unaffected.
ALTER TABLE "users"
  ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tempPasswordExpiresAt" TIMESTAMP(3),
  ADD COLUMN "passwordChangedAt" TIMESTAMP(3);
