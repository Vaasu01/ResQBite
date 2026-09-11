import crypto from "crypto";
import { userRepository } from "../repositories/index.js";
import { auditLogRepository } from "../repositories/index.js";
import { emailService } from "./emailService.js";
import { notificationService } from "./notificationService.js";
import {
  sendEmailOtp,
  verifyEmailOtp,
  sendBankEditOtp,
  verifyBankEditOtp,
  isBankEditOtpVerified,
  consumeBankEditOtpVerified,
  sendChangePasswordOtp,
  verifyChangePasswordOtp,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
  verifyResetToken,
  consumeResetToken,
} from "./emailOtpService.js";
import { sendOtp as mcSendOtp, validateOtp as mcValidateOtp } from "./messageCentralService.js";
import {
  generateTokenPair,
  verifyRefreshToken,
} from "../utils/tokenUtils.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

// In-memory store for contact change verification tokens
// Key: token -> { userId, expiresAt, ... }
const contactChangeTokens = new Map();
// Key: userId -> { currentEmailVerified, currentMobileVerified, phoneVerificationId }
const currentContactVerifyState = new Map();

export const authService = {
  // ─── Register ─────────────────────────────────────────────────────────────────

  register: async (
    { name, email, password, role, phone, organizationName, donorType, registrationNumber, beneficiaryCapacity, address, location, mobileVerified, emailVerified },
    { ipAddress, userAgent } = {}
  ) => {
    const existing = await userRepository.findByEmail(email);
    if (existing) throw AppError.conflict("An account with this email already exists.");

    if (role === "admin") throw AppError.forbidden("Admin accounts cannot be self-registered.");

    // Both mobile and email OTPs must be verified before account creation
    if (!mobileVerified) {
      throw AppError.badRequest("Mobile number OTP verification is required before registering.");
    }
    if (!emailVerified) {
      throw AppError.badRequest("Email OTP verification is required before registering.");
    }

    // Phone is required
    if (!phone || !phone.trim()) {
      throw AppError.badRequest("Mobile number is required.");
    }

    const cleanedDonorType = (role === "donor" && donorType && donorType.trim() !== "") ? donorType : undefined;
    const cleanedOrgName = (organizationName && organizationName.trim() !== "") ? organizationName : undefined;

    // beneficiaryCapacity is required for NGO/recipient role — validator enforces it,
    // but guard here too so it is never silently omitted
    if (role === "ngo" && (!beneficiaryCapacity || Number(beneficiaryCapacity) < 1)) {
      throw AppError.badRequest("Daily beneficiary capacity is required for recipients.");
    }
    const cleanedCapacity = (role === "ngo") ? Number(beneficiaryCapacity) : undefined;

    const user = await userRepository.create({
      name, email, password, role, phone,
      organizationName: cleanedOrgName,
      donorType: cleanedDonorType,
      beneficiaryCapacity: cleanedCapacity,
      registrationNumber,
      address, location,
      status: "pending",
      // Mobile OTP already verified identity — mark email verified immediately.
      // No email verification link is sent. A simple "registration received" email
      // is sent instead, and an "account activated" email fires on admin approval.
      isEmailVerified: true,
    });

    // Save the user (no verification token needed)
    await user.save({ validateBeforeSave: false });

    // Send "registration received — awaiting admin approval" email
    emailService.sendRegistrationReceived(user);

    // Notify admins
    const admins = await userRepository.findByRole("admin");
    admins.forEach((admin) => notificationService.notifyAdminNewUser(admin._id, user));

    await auditLogRepository.log({
      action: "user.register",
      actorId: user._id,
      actorRole: user.role,
      targetModel: "User",
      targetId: user._id,
      after: { email: user.email, role: user.role },
      ipAddress,
      userAgent,
    });

    return user;
  },

  // ─── Verify email ──────────────────────────────────────────────────────────

  verifyEmail: async (rawToken, { ipAddress } = {}) => {
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    const user = await userRepository.findByEmailVerificationToken(hashedToken);

    if (!user) throw AppError.badRequest("Invalid or expired email verification link.");

    if (user.isEmailVerified) {
      return user; // Gracefully return user if already verified
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save({ validateBeforeSave: false });

    // sendEmailVerified removed — email verification link flow no longer used

    await auditLogRepository.log({
      action: "user.email_verified",
      actorId: user._id,
      actorRole: user.role,
      targetModel: "User",
      targetId: user._id,
      ipAddress,
    });

    return user;
  },

  // ─── Resend verification email ──────────────────────────────────────────────

  resendVerificationEmail: async (userId, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (user.isEmailVerified) throw AppError.badRequest("Email is already verified.");

    const verifyToken = user.createEmailVerificationToken();
    await user.save({ validateBeforeSave: false });

    const verifyUrl = `${env.CLIENT_URL}/verify-email/${verifyToken}`;
    await emailService.sendEmailVerification(user, verifyUrl);

    await auditLogRepository.log({
      action: "user.email_verification_sent",
      actorId: user._id,
      actorRole: user.role,
      ipAddress,
    });

    logger.info(`Verification email resent to ${user.email}`);
  },

  // ─── Login ─────────────────────────────────────────────────────────────────

  login: async ({ email, password }, { ipAddress, userAgent } = {}) => {
    const user = await userRepository.findByEmailWithRefreshTokens(email);

    if (!user) throw AppError.unauthorized("Invalid email or password.");

    const passwordMatch = await user.comparePassword(password);
    if (!passwordMatch) throw AppError.unauthorized("Invalid email or password.");

    // Email must be verified before login is allowed (skipped in development)
    if (!user.isEmailVerified && !env.isDevelopment()) {
      throw AppError.forbidden(
        "Please verify your email address before logging in. Check your inbox for a verification link."
      );
    }

    if (user.status === "pending") {
      throw AppError.forbidden("Your account is awaiting admin approval.");
    }
    if (user.status === "suspended") {
      throw AppError.forbidden("Your account has been suspended. Please contact support.");
    }
    if (user.status === "rejected") {
      throw AppError.forbidden("Your account application was rejected.");
    }

    const { accessToken, refreshToken } = generateTokenPair(user._id.toString(), user.role);

    // Store SHA-256 hash of refresh token — never store raw token
    user.addRefreshToken(refreshToken);
    await userRepository.updateLastLogin(user._id, ipAddress);
    await user.save();

    await auditLogRepository.log({
      action: "user.login",
      actorId: user._id,
      actorRole: user.role,
      targetModel: "User",
      targetId: user._id,
      ipAddress,
      userAgent,
    });

    return { user, accessToken, refreshToken };
  },

  // ─── Refresh token ─────────────────────────────────────────────────────────

  refreshToken: async (incomingRefreshToken) => {
    const payload = verifyRefreshToken(incomingRefreshToken);
    const user = await userRepository.findByIdWithRefreshTokens(payload.sub);

    // Compare hash — not plain text
    if (!user || !user.hasRefreshToken(incomingRefreshToken)) {
      throw AppError.unauthorized("Invalid or expired refresh token.");
    }

    // Rotate: remove old hash, add new hash
    user.removeRefreshToken(incomingRefreshToken);
    const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(
      user._id.toString(),
      user.role
    );
    user.addRefreshToken(newRefreshToken);
    await user.save();

    await auditLogRepository.log({
      action: "user.token_refresh",
      actorId: user._id,
      actorRole: user.role,
    });

    return { accessToken, refreshToken: newRefreshToken };
  },

  // ─── Logout ────────────────────────────────────────────────────────────────

  logout: async (userId, refreshToken) => {
    const user = await userRepository.findByIdWithRefreshTokens(userId);
    if (!user) return;

    if (refreshToken) user.removeRefreshToken(refreshToken);
    await user.save();

    await auditLogRepository.log({
      action: "user.logout",
      actorId: userId,
      actorRole: user.role,
    });
  },

  // ─── Forgot password ───────────────────────────────────────────────────────

  forgotPassword: async (email, { ipAddress } = {}) => {
    const user = await userRepository.findByEmail(email);
    // Always succeed — prevent email enumeration
    if (!user) return;

    const resetToken = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });

    const resetUrl = `${env.CLIENT_URL}/reset-password/${resetToken}`;
    await emailService.sendPasswordReset(user, resetUrl);

    await auditLogRepository.log({
      action: "user.password_reset_request",
      actorId: user._id,
      actorRole: user.role,
      ipAddress,
    });

    logger.info(`Password reset link sent to ${email}`);
  },

  // ─── Reset password ────────────────────────────────────────────────────────

  resetPassword: async (token, newPassword) => {
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
    const user = await userRepository.findByPasswordResetToken(hashedToken);

    if (!user) throw AppError.badRequest("Invalid or expired password reset token.");

    user.password = newPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    // Invalidate ALL refresh tokens on password change (force re-login everywhere)
    user.clearAllRefreshTokens();
    await user.save();

    // Security notification
    emailService.sendPasswordChanged(user);

    await auditLogRepository.log({
      action: "user.password_reset",
      actorId: user._id,
      actorRole: user.role,
    });
  },

  // ─── Forgot password with OTP ──────────────────────────────────────────────
  sendForgotPasswordOtp: async (email) => {
    if (!email) throw AppError.badRequest("Email is required.");
    const user = await userRepository.findByEmail(email);
    if (user) {
      await sendForgotPasswordOtp(user.email, user.name);
    }
  },

  verifyForgotPasswordOtp: async (email, otp) => {
    if (!email || !otp) throw AppError.badRequest("Email and OTP code are required.");
    const resetToken = verifyForgotPasswordOtp(email, otp);
    return { resetToken };
  },

  resetPasswordWithOtp: async (resetToken, newPassword) => {
    if (!resetToken || !newPassword) throw AppError.badRequest("Reset token and new password are required.");
    const email = verifyResetToken(resetToken);
    const userWithPw = await userRepository.findByEmailWithRefreshTokens(email);
    if (!userWithPw) throw AppError.notFound("User not found.");

    const isSamePassword = await userWithPw.comparePassword(newPassword);
    if (isSamePassword) {
      throw AppError.badRequest("New password cannot be the same as your previous password. Please avoid previous passwords.");
    }

    userWithPw.password = newPassword;
    userWithPw.clearAllRefreshTokens();
    await userWithPw.save();
    consumeResetToken(resetToken);

    emailService.sendPasswordChanged(userWithPw);

    await auditLogRepository.log({
      action: "user.password_reset",
      actorId: userWithPw._id,
      actorRole: userWithPw.role,
    });
  },

  // ─── Get current user ──────────────────────────────────────────────────────

  getMe: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    return user;
  },

  // ─── Update profile ────────────────────────────────────────────────────────

  updateProfile: async (userId, updates) => {
    // Strip fields that must NEVER be changed after registration
    const {
      role, status, password, email, phone,
      refreshTokenHashes, isEmailVerified,
      ...safeUpdates
    } = updates;
    const updated = await userRepository.updateById(userId, safeUpdates);
    if (!updated) throw AppError.notFound("User not found.");
    return updated;
  },

  // ─── Change password (authenticated) ──────────────────────────────────────

  sendChangePasswordOtp: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    await sendChangePasswordOtp(user.email, user.name);
  },

  changePassword: async (userId, payload, maybeNewPassword) => {
    let currentPassword, newPassword, otp;
    if (typeof payload === "string") {
      currentPassword = payload;
      newPassword = maybeNewPassword;
    } else if (payload && typeof payload === "object") {
      currentPassword = payload.currentPassword;
      newPassword = payload.newPassword;
      otp = payload.otp;
    }

    const user = await userRepository.findByIdWithRefreshTokens(userId);
    if (!user) throw AppError.notFound("User not found.");

    const userWithPw = await userRepository.findByEmailWithRefreshTokens(user.email);

    if (otp) {
      verifyChangePasswordOtp(user.email, otp);
    } else if (currentPassword) {
      const valid = await userWithPw.comparePassword(currentPassword);
      if (!valid) throw AppError.badRequest("Current password is incorrect.");
    } else {
      throw AppError.badRequest("OTP or current password is required.");
    }

    const isSamePassword = await userWithPw.comparePassword(newPassword);
    if (isSamePassword) {
      throw AppError.badRequest("New password cannot be the same as your previous password. Please avoid previous passwords.");
    }

    userWithPw.password = newPassword;
    // Revoke all other sessions; caller gets a new token on next login
    userWithPw.clearAllRefreshTokens();
    await userWithPw.save();

    emailService.sendPasswordChanged(userWithPw);

    await auditLogRepository.log({
      action: "user.password_changed",
      actorId: userId,
      actorRole: userWithPw.role,
    });
  },

  // ─── Bank details edit OTP ────────────────────────────────────────────────────────
  sendBankEditOtp: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (user.role !== "donor") {
      throw AppError.forbidden("Bank details editing is only available for donors.");
    }
    await sendBankEditOtp(user.email, user.name);
  },

  verifyBankEditOtp: async (userId, otp) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (user.role !== "donor") {
      throw AppError.forbidden("Bank details editing is only available for donors.");
    }
    verifyBankEditOtp(user.email, otp);
    return { verified: true };
  },

  // ─── Save donor self-declared bank details for internal settlement ───────────────

  saveDonorBankDetails: async (userId, { accountHolderName, accountNumber, ifscCode, upiId, otp }, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (user.role !== "donor") {
      throw AppError.forbidden("Bank onboarding is only available for donors.");
    }

    if (!accountHolderName || !accountNumber || !ifscCode) {
      throw AppError.badRequest("Account holder name, account number, and IFSC code are required.");
    }

    // Require & verify OTP if editing existing bank details or if OTP is provided
    if (user.bankDetails?.accountNumber || user.bankDetails?.verificationStatus || otp) {
      if (isBankEditOtpVerified(user.email)) {
        consumeBankEditOtpVerified(user.email);
      } else if (otp) {
        verifyBankEditOtp(user.email, otp);
        consumeBankEditOtpVerified(user.email);
      } else {
        throw AppError.badRequest("OTP is required to edit bank details.");
      }
    }

    const maskedNumber = accountNumber.length >= 4
      ? `XXXX XXXX ${accountNumber.slice(-4)}`
      : `XXXX ${accountNumber}`;

    const updatedUser = await userRepository.updateById(userId, {
      bankDetails: {
        accountHolderName,
        accountNumber,
        accountNumberMasked: maskedNumber,
        ifscCode: ifscCode.toUpperCase().trim(),
        upiId: upiId ? upiId.trim() : "",
        verificationStatus: "SELF_DECLARED",
        isVerified: false,
        selfDeclaredAt: new Date(),
      },
      onboardingStep: "bank_provided",
    });

    await auditLogRepository.log({
      action: "donor.bank_details_saved",
      actorId: userId,
      actorRole: "donor",
      targetModel: "User",
      targetId: userId,
      metadata: {
        verificationStatus: "SELF_DECLARED",
        accountHolderName,
        maskedNumber,
      },
      ipAddress,
    });

    // Notify donor that bank details were saved
    try { emailService.sendBankDetailsSaved(updatedUser); } catch (_) {}

    return updatedUser;
  },

  // ─── Contact Change OTP Verification & Update ────────────────────────────

  requestCurrentContactOtps: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");

    let phoneResult = null;
    if (user.phone) {
      phoneResult = await mcSendOtp(user.phone);
    }
    await sendEmailOtp(user.email, user.name);

    return {
      phoneVerificationId: phoneResult?.verificationId || null,
      emailSent: true,
      currentPhone: user.phone ? `XXXXXX${user.phone.slice(-4)}` : null,
      currentEmail: user.email,
    };
  },

  verifyCurrentContactOtps: async (userId, { phoneVerificationId, phoneCode, emailCode }) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");

    if (user.phone && phoneVerificationId) {
      if (!phoneCode) throw AppError.badRequest("Mobile OTP is required.");
      await mcValidateOtp(phoneVerificationId, String(phoneCode).trim());
    }

    if (!emailCode) throw AppError.badRequest("Email OTP is required.");
    verifyEmailOtp(user.email, String(emailCode).trim());

    // Generate contact change authorization token valid for 15 minutes
    const token = crypto.randomBytes(24).toString("hex");
    contactChangeTokens.set(token, {
      userId: String(userId),
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return { contactChangeToken: token };
  },

  sendNewContactOtps: async (userId, { contactChangeToken, newPhone, newEmail }) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid. Please verify current details again.");
    }

    if (!newPhone && !newEmail) {
      throw AppError.badRequest("Please provide a new phone number or new email address.");
    }

    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");

    let newPhoneResult = null;
    if (newPhone && newPhone !== user.phone) {
      const existingPhone = await userRepository.findOne({ phone: newPhone, _id: { $ne: userId } });
      if (existingPhone) {
        throw AppError.conflict("An account with this mobile number already exists.");
      }
      newPhoneResult = await mcSendOtp(newPhone);
    }

    if (newEmail && newEmail.toLowerCase().trim() !== user.email) {
      const existingEmail = await userRepository.findByEmail(newEmail);
      if (existingEmail && String(existingEmail._id) !== String(userId)) {
        throw AppError.conflict("An account with this email address already exists.");
      }
      await sendEmailOtp(newEmail, user.name);
    }

    return {
      newPhoneVerificationId: newPhoneResult?.verificationId || null,
      newEmailSent: Boolean(newEmail),
    };
  },

  sendCurrentEmailOtp: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    await sendEmailOtp(user.email, user.name);
    return { email: user.email };
  },

  verifyCurrentEmailOtp: async (userId, code) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (!code) throw AppError.badRequest("Email OTP code is required.");
    verifyEmailOtp(user.email, String(code).trim());

    let state = currentContactVerifyState.get(String(userId)) || {};
    state.currentEmailVerified = true;
    currentContactVerifyState.set(String(userId), state);

    let contactChangeToken = null;
    if (!user.phone || state.currentMobileVerified) {
      contactChangeToken = crypto.randomBytes(24).toString("hex");
      contactChangeTokens.set(contactChangeToken, {
        userId: String(userId),
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      currentContactVerifyState.delete(String(userId));
    }

    return { verified: true, contactChangeToken };
  },

  sendCurrentMobileOtp: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    if (!user.phone) throw AppError.badRequest("User does not have a registered mobile number.");
    const result = await mcSendOtp(user.phone);
    let state = currentContactVerifyState.get(String(userId)) || {};
    state.phoneVerificationId = result?.verificationId;
    currentContactVerifyState.set(String(userId), state);
    return { phoneVerificationId: result?.verificationId };
  },

  verifyCurrentMobileOtp: async (userId, { phoneVerificationId, phoneCode }) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");
    let state = currentContactVerifyState.get(String(userId)) || {};
    const vid = phoneVerificationId || state.phoneVerificationId;
    if (!vid || !phoneCode) throw AppError.badRequest("Mobile OTP and verification ID are required.");
    await mcValidateOtp(vid, String(phoneCode).trim());

    state.currentMobileVerified = true;
    currentContactVerifyState.set(String(userId), state);

    let contactChangeToken = null;
    if (state.currentEmailVerified) {
      contactChangeToken = crypto.randomBytes(24).toString("hex");
      contactChangeTokens.set(contactChangeToken, {
        userId: String(userId),
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      currentContactVerifyState.delete(String(userId));
    }

    return { verified: true, contactChangeToken };
  },

  sendNewMobileOtp: async (userId, { contactChangeToken, newPhone }) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid.");
    }
    if (!newPhone) throw AppError.badRequest("New mobile number is required.");
    const existingPhone = await userRepository.findOne({ phone: newPhone, _id: { $ne: userId } });
    if (existingPhone) {
      throw AppError.conflict("An account with this mobile number already exists.");
    }
    const result = await mcSendOtp(newPhone);
    session.newPhone = newPhone;
    session.newPhoneVerificationId = result?.verificationId;
    return { phoneVerificationId: result?.verificationId };
  },

  verifyNewMobileOtp: async (userId, { contactChangeToken, newPhone, phoneVerificationId, phoneCode }) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid.");
    }
    const vid = phoneVerificationId || session.newPhoneVerificationId;
    if (!vid || !phoneCode) throw AppError.badRequest("Mobile OTP and verification ID are required.");
    await mcValidateOtp(vid, String(phoneCode).trim());
    session.newPhone = newPhone || session.newPhone;
    session.newPhoneVerified = true;
    return { verified: true };
  },

  sendNewEmailOtp: async (userId, { contactChangeToken, newEmail }) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid.");
    }
    if (!newEmail) throw AppError.badRequest("New email is required.");
    const existingEmail = await userRepository.findByEmail(newEmail);
    if (existingEmail && String(existingEmail._id) !== String(userId)) {
      throw AppError.conflict("An account with this email address already exists.");
    }
    const user = await userRepository.findById(userId);
    await sendEmailOtp(newEmail, user.name);
    session.newEmail = newEmail.toLowerCase().trim();
    return { sent: true };
  },

  verifyNewEmailOtp: async (userId, { contactChangeToken, newEmail, emailCode }) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid.");
    }
    const em = (newEmail || session.newEmail || "").toLowerCase().trim();
    if (!em || !emailCode) throw AppError.badRequest("Email and OTP code are required.");
    verifyEmailOtp(em, String(emailCode).trim());
    session.newEmail = em;
    session.newEmailVerified = true;
    return { verified: true };
  },

  updateContactInfo: async (userId, { contactChangeToken, newPhone, newEmail, newPhoneVerificationId, newPhoneCode, newEmailCode }, { ipAddress } = {}) => {
    const session = contactChangeTokens.get(contactChangeToken);
    if (!session || session.userId !== String(userId) || Date.now() >= session.expiresAt) {
      throw AppError.forbidden("Contact change session has expired or is invalid. Please start again.");
    }

    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");

    const updates = {};

    const targetPhone = newPhone || session.newPhone;
    if (targetPhone && targetPhone !== user.phone) {
      if (session.newPhoneVerified && session.newPhone === targetPhone) {
        updates.phone = targetPhone;
      } else {
        if (!newPhoneVerificationId || !newPhoneCode) {
          throw AppError.badRequest("New mobile OTP and verification ID are required.");
        }
        await mcValidateOtp(newPhoneVerificationId, String(newPhoneCode).trim());
        updates.phone = targetPhone;
      }
    }

    const targetEmail = newEmail || session.newEmail;
    if (targetEmail && targetEmail.toLowerCase().trim() !== user.email) {
      if (session.newEmailVerified && session.newEmail === targetEmail.toLowerCase().trim()) {
        updates.email = targetEmail.toLowerCase().trim();
        updates.isEmailVerified = true;
      } else {
        if (!newEmailCode) {
          throw AppError.badRequest("New email OTP is required.");
        }
        verifyEmailOtp(targetEmail, String(newEmailCode).trim());
        updates.email = targetEmail.toLowerCase().trim();
        updates.isEmailVerified = true;
      }
    }

    if (Object.keys(updates).length === 0) {
      throw AppError.badRequest("No new mobile number or email address provided.");
    }

    const updatedUser = await userRepository.updateById(userId, updates);
    contactChangeTokens.delete(contactChangeToken);

    await auditLogRepository.log({
      action: "user.contact_info_updated",
      actorId: userId,
      actorRole: user.role,
      targetModel: "User",
      targetId: userId,
      metadata: {
        updatedFields: Object.keys(updates),
      },
      ipAddress,
    });

    // Notify user that contact details were updated
    try {
      const fieldLabels = Object.keys(updates)
        .filter((k) => k === "email" || k === "phone")
        .map((k) => (k === "email" ? "Email address" : "Mobile number"))
        .join(" and ");
      if (fieldLabels) emailService.sendContactDetailsUpdated(user, fieldLabels);
    } catch (_) {}

    return updatedUser;
  },
};

