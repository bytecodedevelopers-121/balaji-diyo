import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import slowDown from "express-slow-down";
import env from "./env";

const rateLimitResponse = (message: string) => ({
  status: 429,
  message,
});

/** Applied to every route */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many requests, please try again later."),
});

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Sign-in: 10 failed attempts per account, from any address, then blocked until the window ends. */
export const loginAccountLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many auth attempts, please try again later."),
  skipSuccessfulRequests: true,
  keyGenerator: (req: Request) => {
    const email: unknown = req.body?.email;
    return typeof email === "string" ? email.trim().toLowerCase() : "";
  },
});

/**
 * Sign-in: 50 failed attempts per address, against one password tried on many accounts. Off without
 * PORTAL_PROXY_SECRET: every agency would then share the Next.js server's address and be locked out together.
 */
export const loginIpLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: 50,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many auth attempts, please try again later."),
  skipSuccessfulRequests: true,
  skip: () => !env.PORTAL_PROXY_SECRET,
  keyGenerator: (req: Request) => ipKeyGenerator(req.ip ?? ""),
});

/** Progressive slow-down before the hard block kicks in */
export const speedLimiter = slowDown({
  windowMs: 15 * 60 * 1000,
  delayAfter: 100,
  delayMs: (hits) => hits * 100,
});

/** Anonymous B2B partner registration (creates accounts + stores uploads) — tight per-IP cap */
export const b2bRegisterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many registration attempts, please try again later."),
});

/** Anonymous password-reset requests / attempts */
export const b2bPasswordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many attempts, please try again later."),
});

/**
 * Throttles repeated invalid API keys per IP. Only 401s count, so a legitimate client that
 * hits its own per-key limit (429) is never locked out here.
 */
export const apiKeyFailureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse("Too many invalid API key attempts, please try again later."),
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
});
