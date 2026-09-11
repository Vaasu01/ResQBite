/**
 * messageCentralService.js
 *
 * Wraps the Message Central VerifyNow API.
 * All credentials stay on the backend — nothing is exposed to the frontend.
 *
 * Flow:
 *   1. getAuthToken()  → GET  /auth/v1/authentication/token  (cached, auto-refreshed)
 *   2. sendOtp()       → POST /verification/v3/send
 *   3. validateOtp()   → GET  /verification/v3/validateOtp
 */

import { AppError } from "../utils/AppError.js";
import { logger }   from "../utils/logger.js";

const BASE_URL      = "https://cpaas.messagecentral.com";
const COUNTRY_CODE  = "91";

// Read credentials lazily at call time so dotenv is always loaded first
const getCredentials = () => ({
  customerId: process.env.MESSAGECENTRAL_CUSTOMER_ID,
  email:      process.env.MESSAGECENTRAL_EMAIL,
  password:   process.env.MESSAGECENTRAL_PASSWORD,
});

// ── In-process token cache ───────────────────────────────────────────────────
let _cachedToken   = null;
let _tokenFetchedAt = 0;
// Tokens expire after a long period but we refresh every 23 hours to be safe
const TOKEN_TTL_MS = 23 * 60 * 60 * 1000;

/**
 * Normalise an Indian mobile number to exactly 10 digits.
 * Strips +91 / 91 prefix, spaces, dashes.
 * Throws if the result is not a valid 10-digit number.
 */
function normalisePhone(raw) {
  if (!raw) throw AppError.badRequest("Mobile number is required.");
  let num = String(raw).replace(/[\s\-().]/g, "");
  // Strip country code prefix
  if (num.startsWith("+91")) num = num.slice(3);
  else if (num.startsWith("91") && num.length === 12) num = num.slice(2);
  if (!/^\d{10}$/.test(num)) {
    throw AppError.badRequest("Enter a valid 10-digit Indian mobile number.");
  }
  return num;
}

/**
 * Fetch a fresh auth token from Message Central.
 * Password must be Base64-encoded before sending.
 */
async function fetchFreshToken() {
  const { customerId, email, password } = getCredentials();
  if (!customerId || !email || !password) {
    throw new Error("Message Central credentials not configured in environment.");
  }

  const key = Buffer.from(password, "utf8").toString("base64");

  const url = new URL(`${BASE_URL}/auth/v1/authentication/token`);
  url.searchParams.set("customerId", customerId);
  url.searchParams.set("key",        key);
  url.searchParams.set("scope",      "NEW");
  url.searchParams.set("country",    COUNTRY_CODE);
  url.searchParams.set("email",      email);

  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    logger.error(`[MessageCentral] Token fetch failed ${res.status}: ${body}`);
    throw new Error(`Message Central auth failed (${res.status})`);
  }

  const data = await res.json();
  const token = data?.token;
  if (!token) {
    logger.error("[MessageCentral] Token response missing token field:", data);
    throw new Error("Message Central did not return a token.");
  }

  logger.info("[MessageCentral] Auth token refreshed.");
  return token;
}

/**
 * Return a valid cached token, or fetch a new one.
 */
async function getAuthToken() {
  const now = Date.now();
  if (_cachedToken && (now - _tokenFetchedAt) < TOKEN_TTL_MS) {
    return _cachedToken;
  }
  _cachedToken    = await fetchFreshToken();
  _tokenFetchedAt = Date.now();
  return _cachedToken;
}

/**
 * Send an OTP to the given mobile number via Message Central VerifyNow.
 *
 * @param {string} mobileNumber  Raw phone number (10-digit or with +91 prefix)
 * @returns {{ verificationId: string }}
 */
export async function sendOtp(mobileNumber) {
  const phone = normalisePhone(mobileNumber);
  const token = await getAuthToken();
  const { customerId } = getCredentials();

  const url = new URL(`${BASE_URL}/verification/v3/send`);
  url.searchParams.set("countryCode",  COUNTRY_CODE);
  url.searchParams.set("customerId",   customerId);
  url.searchParams.set("flowType",     "SMS");
  url.searchParams.set("mobileNumber", phone);

  const res = await fetch(url.toString(), {
    method:  "POST",
    headers: { authToken: token },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // If token expired, try once with a fresh token
    if (res.status === 401) {
      _cachedToken = null;
      return sendOtp(mobileNumber); // single retry
    }
    logger.error(`[MessageCentral] sendOtp failed ${res.status}:`, data);
    throw AppError.badRequest(
      data?.message || "Failed to send OTP. Please try again."
    );
  }

  const verificationId = data?.data?.verificationId ?? data?.verificationId;
  if (!verificationId) {
    logger.error("[MessageCentral] sendOtp response missing verificationId:", data);
    throw AppError.badRequest("OTP service returned an unexpected response.");
  }

  logger.info(`[MessageCentral] OTP sent to +91${phone}, verificationId=${verificationId}`);
  return { verificationId };
}

/**
 * Validate an OTP entered by the user.
 *
 * @param {string} verificationId  ID returned by sendOtp
 * @param {string} code            6-digit OTP entered by the user
 * @returns {boolean}  true if valid
 */
export async function validateOtp(verificationId, code) {
  if (!verificationId || !code) {
    throw AppError.badRequest("Verification ID and OTP code are required.");
  }

  const token = await getAuthToken();
  const { customerId } = getCredentials();

  const url = new URL(`${BASE_URL}/verification/v3/validateOtp`);
  url.searchParams.set("verificationId", verificationId);
  url.searchParams.set("customerId",     customerId);
  url.searchParams.set("code",           String(code).trim());

  const res = await fetch(url.toString(), {
    method:  "GET",
    headers: { authToken: token },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      _cachedToken = null;
      return validateOtp(verificationId, code); // single retry
    }
    // 400 usually means wrong OTP or expired
    const msg = data?.message || "Invalid or expired OTP.";
    logger.warn(`[MessageCentral] validateOtp failed ${res.status}: ${msg}`);
    throw AppError.badRequest(msg);
  }

  // responseCode "200" in the payload body means success
  const responseCode = String(data?.data?.responseCode ?? data?.responseCode ?? "");
  const verified = responseCode === "200" || data?.data?.verificationStatus === "VERIFICATION_COMPLETED";

  if (!verified) {
    const msg = data?.data?.errorMessage || data?.message || "Invalid or expired OTP.";
    throw AppError.badRequest(msg);
  }

  logger.info(`[MessageCentral] OTP verified for verificationId=${verificationId}`);
  return true;
}

/**
 * Send a plain notification SMS (not an OTP) via Message Central.
 * Used for claim lifecycle notifications to donors.
 * Silently swallows errors — SMS failure must never crash a request.
 *
 * @param {string} mobileNumber  Raw phone number
 * @param {string} message       SMS body text (max ~160 chars)
 */
export async function sendSms(mobileNumber, message) {
  let phone;
  try {
    phone = normalisePhone(mobileNumber);
  } catch (_) {
    logger.warn(`[MessageCentral] sendSms skipped — invalid number: ${mobileNumber}`);
    return;
  }

  try {
    const token = await getAuthToken();
    const { customerId } = getCredentials();

    // Use Message Central's /verification/v3/send endpoint with a custom message param.
    // This works for both OTP and plain transactional SMS — the message param sets the body.
    const url = new URL(`${BASE_URL}/verification/v3/send`);
    url.searchParams.set("countryCode",  COUNTRY_CODE);
    url.searchParams.set("customerId",   customerId);
    url.searchParams.set("flowType",     "SMS");
    url.searchParams.set("mobileNumber", phone);
    url.searchParams.set("message",      message.slice(0, 160));

    const res = await fetch(url.toString(), {
      method:  "POST",
      headers: { authToken: token },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.warn(`[MessageCentral] sendSms failed ${res.status}: ${body}`);
      return;
    }

    logger.info(`[MessageCentral] SMS sent to +91${phone}`);
  } catch (err) {
    // Never throw — SMS failure must not crash any request
    logger.warn(`[MessageCentral] sendSms error: ${err.message}`);
  }
}
