import { Resend } from "resend";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

let resendClient = null;

/**
 * Returns a configured Resend client instance, or null if RESEND_API_KEY is not configured.
 */
export const getResendClient = () => {
  if (resendClient) return resendClient;

  if (!env.RESEND_API_KEY) {
    logger.warn("[Email] No RESEND_API_KEY configured — emails will be logged only.");
    return null;
  }

  resendClient = new Resend(env.RESEND_API_KEY);
  return resendClient;
};

/**
 * Reset client cache (primarily for tests)
 */
export const resetResendClient = () => {
  resendClient = null;
};

/**
 * Set client instance (primarily for test mocking)
 */
export const setResendClient = (client) => {
  resendClient = client;
};


/**
 * Backward-compatible alias for existing callers (e.g. server.js startup warmup).
 */
export const getTransporter = () => getResendClient();

/**
 * Email ready status helper
 */
export const isEmailReady = () => Boolean(env.RESEND_API_KEY);
export const isSmtpReady = isEmailReady;

