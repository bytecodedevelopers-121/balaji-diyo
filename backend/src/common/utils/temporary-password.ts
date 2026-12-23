import { randomInt } from 'crypto';

/** How long a system-generated temporary password can be used to sign in. */
export const TEMP_PASSWORD_TTL_MS = 72 * 60 * 60 * 1000;

// No look-alikes (0/O, 1/l/I) so a password read from an email can be typed without guessing.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const DIGITS = '23456789';
const ALPHABET = LETTERS + DIGITS;

/**
 * A one-time password for a new account, e.g. `Kp7m-Qx3r-Tz9w-Hn4b`: 16 characters from a 56-symbol alphabet
 * (~92 bits) drawn with `crypto.randomInt` (uniform, no modulo bias), grouped in fours for readability. It always
 * contains a letter and a digit, so it satisfies the partner password policy.
 */
export function generateTemporaryPassword(): string {
  for (;;) {
    const chars = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]!);
    if (chars.some((c) => DIGITS.includes(c)) && chars.some((c) => LETTERS.includes(c))) {
      return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join('')).join('-');
    }
  }
}

/** Partner portal password policy (same rule as the staff-issued reset link and the team invite). */
export function partnerPasswordProblem(password: string): string | null {
  if (password.length < 8 || password.length > 72) return 'Password must be 8–72 characters';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must contain a letter and a digit';
  return null;
}
