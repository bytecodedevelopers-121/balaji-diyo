import { z } from 'zod';

const B2BRoleEnum = z.enum(['AGENCY_ADMIN', 'BOOKING_AGENT', 'FINANCE_MANAGER', 'SALES_MARKETING', 'TOUR_OPERATOR']);

export const InviteTeamMemberDto = z.object({
  email: z.string().trim().email().max(254),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  b2bRole: B2BRoleEnum.optional(),
  /** A custom role defined by this agency (instead of a built-in b2bRole). */
  roleId: z.string().min(1).max(64).optional(),
  // Initial password set by the inviting admin and shared out-of-band (no invite-email flow yet).
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a digit'),
});
export type InviteTeamMemberDtoType = z.infer<typeof InviteTeamMemberDto>;

export const UpdateTeamMemberDto = z
  .object({
    b2bRole: B2BRoleEnum.optional(),
    roleId: z.string().min(1).max(64).optional(),
    isActive: z.boolean().optional(),
    // true/false overrides the role default for which bookings this user sees; null restores the default.
    seeAllBookings: z.boolean().nullable().optional(),
  })
  .refine((v) => !(v.b2bRole && v.roleId), { message: 'Provide b2bRole or roleId, not both' })
  .refine((v) => v.b2bRole !== undefined || v.roleId !== undefined || v.isActive !== undefined || v.seeAllBookings !== undefined, { message: 'Provide b2bRole, isActive and/or seeAllBookings' });
export type UpdateTeamMemberDtoType = z.infer<typeof UpdateTeamMemberDto>;

export const TeamMemberParamsDto = z.object({ userId: z.string().min(1).max(64) });

export const PartnerRoleDto = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional(),
  permissions: z.array(z.string().min(3).max(60)).min(1).max(40),
});
export type PartnerRoleDtoType = z.infer<typeof PartnerRoleDto>;
export const RoleParamsDto = z.object({ roleId: z.string().min(1).max(64) });
