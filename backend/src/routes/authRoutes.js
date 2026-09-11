import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "../controllers/authController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import { uploadSingle } from "../middlewares/upload.js";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
  saveBankDetailsSchema,
} from "../validators/authValidators.js";
import { env } from "../config/env.js";

const router = Router();

// ─── Per-route rate limiters ──────────────────────────────────────────────────
const makeLimiter = (max, windowMin, message) =>
  rateLimit({
    windowMs: windowMin * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    skip: () => !env.isProduction() || env.isTest(),
  });

const registerLimiter     = makeLimiter(10, 60,  "Too many registrations from this IP. Please try again in an hour.");
const loginLimiter        = makeLimiter(20, 15,  "Too many login attempts. Please try again in 15 minutes.");
const forgotPasswordLimiter = makeLimiter(5, 60, "Too many password reset requests. Please try again in an hour.");
const otpSendLimiter      = makeLimiter(5,  10,  "Too many OTP requests. Please wait 10 minutes before trying again.");
const otpVerifyLimiter    = makeLimiter(10, 10,  "Too many OTP verification attempts. Please wait 10 minutes.");
const emailOtpSendLimiter   = makeLimiter(5,  10,  "Too many email OTP requests. Please wait 10 minutes.");
const emailOtpVerifyLimiter = makeLimiter(10, 10,  "Too many email OTP verification attempts. Please wait 10 minutes.");

// ─── Public routes ────────────────────────────────────────────────────────────
router.post("/register",        registerLimiter,      validate(registerSchema),       authController.register);
router.post("/login",           loginLimiter,         validate(loginSchema),          authController.login);
router.post("/refresh",                                                                authController.refresh);
router.post("/forgot-password", forgotPasswordLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post("/forgot-password-otp", forgotPasswordLimiter, authController.sendForgotPasswordOtp);
router.post("/verify-forgot-password-otp", authController.verifyForgotPasswordOtp);
router.post("/reset-password-otp", authController.resetPasswordWithOtp);
router.post("/reset-password/:token", validate(resetPasswordSchema), authController.resetPassword);

// ─── Mobile OTP (used during registration) ────────────────────────────────────
router.post("/send-otp",          otpSendLimiter,        authController.sendOtp);
router.post("/verify-otp",        otpVerifyLimiter,      authController.verifyOtp);

// ─── Email OTP (used during registration) ────────────────────────────────────
router.post("/send-email-otp",    emailOtpSendLimiter,   authController.sendEmailOtp);
router.post("/verify-email-otp",  emailOtpVerifyLimiter, authController.verifyEmailOtp);

// ─── Authenticated routes ─────────────────────────────────────────────────────
router.use(authenticate);

router.post("/logout",     authController.logout);
router.get("/me",          authController.getMe);
router.put("/me",          validate(updateProfileSchema), authController.updateProfile);
router.put("/me/avatar",   uploadSingle("avatar"),        authController.updateProfile);
router.post("/change-password-otp", emailOtpSendLimiter,  authController.sendChangePasswordOtp);
router.put("/me/password", validate(changePasswordSchema), authController.changePassword);
router.post("/bank-edit-otp", emailOtpSendLimiter, authController.sendBankEditOtp);
router.post("/bank-edit-otp/verify", authController.verifyBankEditOtp);
router.post("/bank-details", validate(saveBankDetailsSchema), authController.saveBankDetails);

// ─── Contact Change Flows ───────────────────────────────────────────────────
router.post("/contact-change/request-current-otps", authController.requestCurrentContactOtps);
router.post("/contact-change/verify-current-otps",  authController.verifyCurrentContactOtps);
router.post("/contact-change/send-current-email-otp", emailOtpSendLimiter, authController.sendCurrentEmailOtp);
router.post("/contact-change/verify-current-email-otp", authController.verifyCurrentEmailOtp);
router.post("/contact-change/send-current-mobile-otp", otpSendLimiter, authController.sendCurrentMobileOtp);
router.post("/contact-change/verify-current-mobile-otp", authController.verifyCurrentMobileOtp);
router.post("/contact-change/send-new-otps",        authController.sendNewContactOtps);
router.post("/contact-change/send-new-mobile-otp",  otpSendLimiter, authController.sendNewMobileOtp);
router.post("/contact-change/verify-new-mobile-otp", authController.verifyNewMobileOtp);
router.post("/contact-change/send-new-email-otp",   emailOtpSendLimiter, authController.sendNewEmailOtp);
router.post("/contact-change/verify-new-email-otp",  authController.verifyNewEmailOtp);
router.put("/contact-change/update",                 authController.updateContactInfo);

export default router;

