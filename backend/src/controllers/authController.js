import { authService } from "../services/index.js";
import { uploadService } from "../services/index.js";
import { successResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";
import { getRefreshTokenCookieOptions } from "../utils/tokenUtils.js";
import { env } from "../config/env.js";
import { sendOtp as mcSendOtp, validateOtp as mcValidateOtp } from "../services/messageCentralService.js";
import { sendEmailOtp, verifyEmailOtp } from "../services/emailOtpService.js";

const getRequestMeta = (req) => ({
  ipAddress: req.ip || req.socket?.remoteAddress,
  userAgent: req.headers["user-agent"],
});

const REFRESH_COOKIE_CLEAR_OPTIONS = () => ({
  httpOnly: true,
  secure: env.isProduction(),
  sameSite: env.isProduction() ? "strict" : "lax",
  path: "/api/v1/auth",
});

export const authController = {
  // ─── Register ───────────────────────────────────────────────────────────────
  register: catchAsync(async (req, res) => {
    const user = await authService.register(req.body, getRequestMeta(req));    return successResponse(res, {
      statusCode: 201,
      message:
        "Registration successful. Please check your email to verify your address, then await admin approval.",
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
      },
    });
  }),

  // ─── Verify email ────────────────────────────────────────────────────────────
  verifyEmail: catchAsync(async (req, res) => {
    const { token } = req.params;
    const user = await authService.verifyEmail(token, getRequestMeta(req));
    return successResponse(res, {
      message: "Email verified successfully. Your account is pending admin approval.",
      data: {
        _id: user._id,
        email: user.email,
        isEmailVerified: user.isEmailVerified,
        status: user.status,
      },
    });
  }),

  // ─── Resend verification email ───────────────────────────────────────────────
  resendVerification: catchAsync(async (req, res) => {
    // Works for both unauthenticated (email in body) and authenticated users
    let userId;
    if (req.user) {
      userId = req.user._id;
    } else {
      // Public: look up by email — silently succeed to avoid enumeration
      const { userRepository } = await import("../repositories/index.js");
      const user = await userRepository.findByEmail(req.body.email || "");
      if (!user) {
        return successResponse(res, {
          message: "If that email is registered, a verification link has been sent.",
        });
      }
      userId = user._id;
    }

    await authService.resendVerificationEmail(userId, getRequestMeta(req));
    return successResponse(res, {
      message: "Verification email sent. Please check your inbox.",
    });
  }),

  // ─── Login ───────────────────────────────────────────────────────────────────
  login: catchAsync(async (req, res) => {
    const { email, password } = req.body;
    const { user, accessToken, refreshToken } = await authService.login(
      { email, password },
      getRequestMeta(req)
    );

    res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions());

    return successResponse(res, {
      message: "Login successful.",
      data: {
        accessToken,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          isEmailVerified: user.isEmailVerified,
          avatar: user.avatar,
          organizationName: user.organizationName,
          phone: user.phone,
          donorType: user.donorType,
        },
      },
    });
  }),

  // ─── Refresh token ────────────────────────────────────────────────────────────
  refresh: catchAsync(async (req, res) => {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!incomingToken) {
      return res
        .status(401)
        .json({ success: false, message: "Refresh token not provided." });
    }

    const { accessToken, refreshToken } = await authService.refreshToken(incomingToken);
    res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions());

    return successResponse(res, {
      message: "Token refreshed.",
      data: { accessToken },
    });
  }),

  // ─── Logout ───────────────────────────────────────────────────────────────────
  logout: catchAsync(async (req, res) => {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    await authService.logout(req.user._id, refreshToken);

    res.clearCookie("refreshToken", REFRESH_COOKIE_CLEAR_OPTIONS());

    return successResponse(res, { message: "Logged out successfully." });
  }),

  // ─── Forgot password ──────────────────────────────────────────────────────────
  forgotPassword: catchAsync(async (req, res) => {
    await authService.forgotPassword(req.body.email, getRequestMeta(req));
    return successResponse(res, {
      message:
        "If an account with that email exists, a password reset link has been sent.",
    });
  }),

  sendForgotPasswordOtp: catchAsync(async (req, res) => {
    await authService.sendForgotPasswordOtp(req.body.email);
    return successResponse(res, {
      message: "If an account with that email exists, a 6-digit OTP has been sent.",
    });
  }),

  verifyForgotPasswordOtp: catchAsync(async (req, res) => {
    const { email, otp } = req.body;
    const result = await authService.verifyForgotPasswordOtp(email, otp);
    return successResponse(res, {
      message: "OTP verified successfully.",
      data: result,
    });
  }),

  resetPasswordWithOtp: catchAsync(async (req, res) => {
    const { resetToken, password } = req.body;
    await authService.resetPasswordWithOtp(resetToken, password);
    return successResponse(res, {
      message: "Password changed successfully. Please log in with your new password.",
    });
  }),

  // ─── Reset password ───────────────────────────────────────────────────────────
  resetPassword: catchAsync(async (req, res) => {
    const { token } = req.params;
    const { password } = req.body;
    await authService.resetPassword(token, password);
    return successResponse(res, {
      message: "Password reset successful. Please log in with your new password.",
    });
  }),

  // ─── Get current user ─────────────────────────────────────────────────────────
  getMe: catchAsync(async (req, res) => {
    const user = await authService.getMe(req.user._id);
    return successResponse(res, { data: user });
  }),

  // ─── Update profile ───────────────────────────────────────────────────────────
  updateProfile: catchAsync(async (req, res) => {
    const updates = { ...req.body };

    if (req.file) {
      // Delete old avatar from Cloudinary before uploading new one
      const existing = await authService.getMe(req.user._id);
      if (existing?.avatar?.publicId) {
        await uploadService.deleteImage(existing.avatar.publicId);
      }
      const uploaded = await uploadService.uploadAvatar(req.file);
      updates.avatar = uploaded;
    }

    const updated = await authService.updateProfile(req.user._id, updates);
    return successResponse(res, { message: "Profile updated.", data: updated });
  }),

  // ─── Change password ──────────────────────────────────────────────────────────
  changePassword: catchAsync(async (req, res) => {
    await authService.changePassword(req.user._id, req.body);

    // Clear refresh token cookie — user must re-login
    res.clearCookie("refreshToken", REFRESH_COOKIE_CLEAR_OPTIONS());

    return successResponse(res, {
      message: "Password changed successfully. Please log in again.",
    });
  }),

  sendChangePasswordOtp: catchAsync(async (req, res) => {
    await authService.sendChangePasswordOtp(req.user._id);
    return successResponse(res, {
      message: "OTP sent to your registered email.",
    });
  }),

  saveBankDetails: catchAsync(async (req, res) => {
    const user = await authService.saveDonorBankDetails(req.user._id, req.body);
    return successResponse(res, {
      message: "Bank details saved and Razorpay account linked successfully.",
      data: user,
    });
  }),

  sendBankEditOtp: catchAsync(async (req, res) => {
    await authService.sendBankEditOtp(req.user._id);
    return successResponse(res, {
      message: "OTP sent to your registered email.",
    });
  }),

  verifyBankEditOtp: catchAsync(async (req, res) => {
    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ success: false, message: "OTP is required." });
    }
    const result = await authService.verifyBankEditOtp(req.user._id, otp);
    return successResponse(res, {
      message: "Bank edit OTP verified successfully.",
      data: result,
    });
  }),

  // ─── Send mobile OTP (registration pre-check) ────────────────────────────────
  sendOtp: catchAsync(async (req, res) => {
    const { mobileNumber } = req.body;
    if (!mobileNumber) {
      return res.status(400).json({ success: false, message: "mobileNumber is required." });
    }
    const result = await mcSendOtp(mobileNumber);
    // Return only the verificationId — never return OTP or credentials
    return successResponse(res, {
      message: "OTP sent successfully. Please check your phone.",
      data: { verificationId: result.verificationId },
    });
  }),

  // ─── Verify mobile OTP (registration pre-check) ──────────────────────────────
  verifyOtp: catchAsync(async (req, res) => {
    const { verificationId, code } = req.body;
    if (!verificationId || !code) {
      return res.status(400).json({ success: false, message: "verificationId and code are required." });
    }
    await mcValidateOtp(verificationId, String(code).trim());
    return successResponse(res, {
      message: "Mobile number verified successfully.",
    });
  }),

  // ─── Send email OTP (registration pre-check) ─────────────────────────────────
  sendEmailOtp: catchAsync(async (req, res) => {
    const { email, name } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: "email is required." });
    }
    await sendEmailOtp(email, name || "");
    return successResponse(res, {
      message: "Email OTP sent. Please check your inbox.",
    });
  }),

  // ─── Verify email OTP (registration pre-check) ───────────────────────────────
  verifyEmailOtp: catchAsync(async (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ success: false, message: "email and code are required." });
    }
    verifyEmailOtp(email, String(code).trim());
    return successResponse(res, {
      message: "Email address verified successfully.",
    });
  }),

  // ─── Contact Change Endpoints (4-step security flow) ─────────────────────
  requestCurrentContactOtps: catchAsync(async (req, res) => {
    const data = await authService.requestCurrentContactOtps(req.user._id);
    return successResponse(res, {
      message: "Verification OTPs sent to your current mobile number and email address.",
      data,
    });
  }),

  verifyCurrentContactOtps: catchAsync(async (req, res) => {
    const data = await authService.verifyCurrentContactOtps(req.user._id, req.body);
    return successResponse(res, {
      message: "Current contact details verified. You may now enter your new mobile number and email.",
      data,
    });
  }),

  sendNewContactOtps: catchAsync(async (req, res) => {
    const data = await authService.sendNewContactOtps(req.user._id, req.body);
    return successResponse(res, {
      message: "Verification OTPs sent to your new contact details.",
      data,
    });
  }),

  updateContactInfo: catchAsync(async (req, res) => {
    const data = await authService.updateContactInfo(req.user._id, req.body, getRequestMeta(req));
    return successResponse(res, {
      message: "Contact details updated successfully.",
      data,
    });
  }),

  // ─── Granular Contact Change Handlers (Two-Phase Flow) ────────────────────
  sendCurrentEmailOtp: catchAsync(async (req, res) => {
    const data = await authService.sendCurrentEmailOtp(req.user._id);
    return successResponse(res, {
      message: "OTP sent to your registered email address.",
      data,
    });
  }),

  verifyCurrentEmailOtp: catchAsync(async (req, res) => {
    const data = await authService.verifyCurrentEmailOtp(req.user._id, req.body.code || req.body.otp);
    return successResponse(res, {
      message: "Current email verified successfully.",
      data,
    });
  }),

  sendCurrentMobileOtp: catchAsync(async (req, res) => {
    const data = await authService.sendCurrentMobileOtp(req.user._id);
    return successResponse(res, {
      message: "OTP sent to your registered mobile number.",
      data,
    });
  }),

  verifyCurrentMobileOtp: catchAsync(async (req, res) => {
    const data = await authService.verifyCurrentMobileOtp(req.user._id, req.body);
    return successResponse(res, {
      message: "Current mobile verified successfully.",
      data,
    });
  }),

  sendNewMobileOtp: catchAsync(async (req, res) => {
    const data = await authService.sendNewMobileOtp(req.user._id, req.body);
    return successResponse(res, {
      message: "OTP sent to new mobile number.",
      data,
    });
  }),

  verifyNewMobileOtp: catchAsync(async (req, res) => {
    const data = await authService.verifyNewMobileOtp(req.user._id, req.body);
    return successResponse(res, {
      message: "New mobile verified successfully.",
      data,
    });
  }),

  sendNewEmailOtp: catchAsync(async (req, res) => {
    const data = await authService.sendNewEmailOtp(req.user._id, req.body);
    return successResponse(res, {
      message: "OTP sent to new email address.",
      data,
    });
  }),

  verifyNewEmailOtp: catchAsync(async (req, res) => {
    const data = await authService.verifyNewEmailOtp(req.user._id, req.body);
    return successResponse(res, {
      message: "New email verified successfully.",
      data,
    });
  }),
};
