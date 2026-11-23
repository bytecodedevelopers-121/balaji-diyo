import { z } from 'zod';

export const ForgotPasswordDto = z.object({ email: z.string().trim().email().max(254) });

export const ResetPasswordDto = z.object({
  token: z.string().trim().min(20).max(200),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a digit'),
});
