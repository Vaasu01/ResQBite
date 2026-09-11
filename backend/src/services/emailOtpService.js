/**
 * emailOtpService.js
 *
 * Generates, stores and validates short-lived 6-digit email OTPs for
 * registration verification. Uses an in-process Map — no DB required.
 *
 * Entry format: { codeHash, expiresAt, attempts }
 * TTL: 10 minutes
 * Max verify attempts: 5 (prevents brute-force)
 */

import crypto     from "crypto";
import { AppError } from "../utils/AppError.js";
import { logger  } from "../utils/logger.js";
import { emailService } from "./emailService.js";

const OTP_TTL_MS      = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS    = 5;

// key → { codeHash, expiresAt, attempts }
const store = new Map();

/** sha-256 of a plain code */
const hashCode = (code) =>
  crypto.createHash("sha256").update(String(code)).digest("hex");

/** Normalise email key */
const key = (email) => email.toLowerCase().trim();

/**
 * Generate a 6-digit OTP, store its hash, and email it.
 * Overwrites any existing pending OTP for this email (resend case).
 */
export async function sendEmailOtp(email, name = "") {
  if (!email) throw AppError.badRequest("Email is required.");

  // Generate random 6-digit code
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const entry = {
    codeHash:  hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts:  0,
  };
  store.set(key(email), entry);

  // Send email — never log the plain code in production
  if (process.env.NODE_ENV !== "production") {
    logger.info(`[EmailOTP] DEV code for ${email}: ${code}`);
  }

  await emailService.sendEmailOtp(email, name, code);
  logger.info(`[EmailOTP] OTP sent to ${email}`);
}

/**
 * Validate a code entered by the user.
 * Throws AppError with a user-friendly message on failure.
 * Returns true on success and removes the entry.
 */
export function verifyEmailOtp(email, code) {
  if (!email || !code) {
    throw AppError.badRequest("Email and OTP code are required.");
  }

  const entry = store.get(key(email));
  if (!entry) {
    throw AppError.badRequest("No OTP found for this email. Please request a new one.");
  }

  if (Date.now() > entry.expiresAt) {
    store.delete(key(email));
    throw AppError.badRequest("Email OTP has expired. Please request a new one.");
  }

  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    store.delete(key(email));
    throw AppError.badRequest("Too many incorrect attempts. Please request a new OTP.");
  }

  if (hashCode(String(code).trim()) !== entry.codeHash) {
    throw AppError.badRequest(
      `Invalid email OTP. ${MAX_ATTEMPTS - entry.attempts} attempt(s) remaining.`
    );
  }

  // Success — remove entry so it cannot be reused
  store.delete(key(email));
  logger.info(`[EmailOTP] Verified for ${email}`);
  return true;
}

/**
 * Generate a 6-digit OTP for editing bank account details, store its hash, and email it.
 */
export async function sendBankEditOtp(email, name = "") {
  if (!email) throw AppError.badRequest("Email is required.");

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const entry = {
    codeHash:  hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts:  0,
  };
  store.set(`bank_edit:${key(email)}`, entry);

  if (process.env.NODE_ENV !== "production") {
    logger.info(`[EmailOTP] DEV bank edit code for ${email}: ${code}`);
  }

  await emailService.sendBankEditOtp(email, name, code);
  logger.info(`[EmailOTP] Bank edit OTP sent to ${email}`);
}

/**
 * Validate a bank edit code entered by the user.
 * Throws AppError on failure.
 * Returns true on success and removes the entry.
 */
export function verifyBankEditOtp(email, code) {
  if (!email || !code) {
    throw AppError.badRequest("Email and OTP code are required.");
  }

  const k = `bank_edit:${key(email)}`;
  const entry = store.get(k);
  if (!entry) {
    throw AppError.badRequest("No OTP found for this email. Please request a new one.");
  }

  if (Date.now() > entry.expiresAt) {
    store.delete(k);
    throw AppError.badRequest("Email OTP has expired. Please request a new one.");
  }

  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    store.delete(k);
    throw AppError.badRequest("Too many incorrect attempts. Please request a new OTP.");
  }

  if (hashCode(String(code).trim()) !== entry.codeHash) {
    throw AppError.badRequest(
      `Invalid email OTP. ${MAX_ATTEMPTS - entry.attempts} attempt(s) remaining.`
    );
  }

  store.delete(k);
  // Mark email as verified for bank edit for 15 minutes
  store.set(`bank_verified:${key(email)}`, { expiresAt: Date.now() + 15 * 60 * 1000 });
  logger.info(`[EmailOTP] Bank edit OTP verified for ${email}`);
  return true;
}

export function isBankEditOtpVerified(email) {
  const k = `bank_verified:${key(email)}`;
  const entry = store.get(k);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    store.delete(k);
    return false;
  }
  return true;
}

export function consumeBankEditOtpVerified(email) {
  store.delete(`bank_verified:${key(email)}`);
}

/**
 * ── Change Password OTP ────────────────────────────────────────────────────────
 */
export async function sendChangePasswordOtp(email, name = "") {
  if (!email) throw AppError.badRequest("Email is required.");
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const entry = {
    codeHash:  hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts:  0,
  };
  store.set(`change_pw:${key(email)}`, entry);

  if (process.env.NODE_ENV !== "production") {
    logger.info(`[EmailOTP] DEV change password code for ${email}: ${code}`);
  }

  await emailService.sendChangePasswordOtp(email, name, code);
  logger.info(`[EmailOTP] Change password OTP sent to ${email}`);
}

export function verifyChangePasswordOtp(email, code) {
  if (!email || !code) {
    throw AppError.badRequest("Email and OTP code are required.");
  }
  const k = `change_pw:${key(email)}`;
  const entry = store.get(k);
  if (!entry) {
    throw AppError.badRequest("No OTP found. Please click 'Send' to request a new OTP.");
  }
  if (Date.now() > entry.expiresAt) {
    store.delete(k);
    throw AppError.badRequest("OTP has expired. Please request a new OTP.");
  }
  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    store.delete(k);
    throw AppError.badRequest("Too many incorrect attempts. Please request a new OTP.");
  }
  if (hashCode(String(code).trim()) !== entry.codeHash) {
    throw AppError.badRequest(
      `Invalid OTP. ${MAX_ATTEMPTS - entry.attempts} attempt(s) remaining.`
    );
  }
  store.delete(k);
  logger.info(`[EmailOTP] Change password OTP verified for ${email}`);
  return true;
}

/**
 * ── Forgot Password OTP ────────────────────────────────────────────────────────
 */
export async function sendForgotPasswordOtp(email, name = "") {
  if (!email) throw AppError.badRequest("Email is required.");
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const entry = {
    codeHash:  hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts:  0,
  };
  store.set(`forgot_pw:${key(email)}`, entry);

  if (process.env.NODE_ENV !== "production") {
    logger.info(`[EmailOTP] DEV forgot password code for ${email}: ${code}`);
  }

  await emailService.sendForgotPasswordOtp(email, name, code);
  logger.info(`[EmailOTP] Forgot password OTP sent to ${email}`);
}

export function verifyForgotPasswordOtp(email, code) {
  if (!email || !code) {
    throw AppError.badRequest("Email and OTP code are required.");
  }
  const k = `forgot_pw:${key(email)}`;
  const entry = store.get(k);
  if (!entry) {
    throw AppError.badRequest("No OTP found for this email. Please request a new one.");
  }
  if (Date.now() > entry.expiresAt) {
    store.delete(k);
    throw AppError.badRequest("OTP has expired. Please request a new one.");
  }
  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    store.delete(k);
    throw AppError.badRequest("Too many incorrect attempts. Please request a new OTP.");
  }
  if (hashCode(String(code).trim()) !== entry.codeHash) {
    throw AppError.badRequest(
      `Invalid OTP. ${MAX_ATTEMPTS - entry.attempts} attempt(s) remaining.`
    );
  }
  store.delete(k);

  const resetToken = crypto.randomBytes(32).toString("hex");
  store.set(`reset_token:${resetToken}`, {
    email: key(email),
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
  logger.info(`[EmailOTP] Forgot password OTP verified for ${email}`);
  return resetToken;
}

export function verifyResetToken(resetToken) {
  if (!resetToken) throw AppError.badRequest("Reset token is required.");
  const entry = store.get(`reset_token:${resetToken}`);
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) store.delete(`reset_token:${resetToken}`);
    throw AppError.badRequest("Password reset session has expired. Please start again.");
  }
  return entry.email;
}

export function consumeResetToken(resetToken) {
  store.delete(`reset_token:${resetToken}`);
}
