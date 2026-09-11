import apiClient from "./apiClient.js";

export const authService = {
  register: (data) => apiClient.post("/auth/register", data),

  /** Step 1 of registration: send SMS OTP to mobile number via backend → Message Central */
  sendOtp: (mobileNumber) => apiClient.post("/auth/send-otp", { mobileNumber }),

  /** Step 2 of registration: verify the SMS OTP received on mobile */
  verifyOtp: (verificationId, code) =>
    apiClient.post("/auth/verify-otp", { verificationId, code: String(code) }),

  /** Step 1 of registration: send 6-digit OTP to email address */
  sendEmailOtp: (email, name) => apiClient.post("/auth/send-email-otp", { email, name }),

  /** Step 2 of registration: verify the 6-digit email OTP */
  verifyEmailOtp: (email, code) =>
    apiClient.post("/auth/verify-email-otp", { email, code: String(code) }),

  login: async (credentials) => {
    const res = await apiClient.post("/auth/login", credentials);
    if (res.data?.data?.accessToken) {
      sessionStorage.setItem("accessToken", res.data.data.accessToken);
      localStorage.setItem("accessToken", res.data.data.accessToken);
    }
    return res;
  },

  logout: async () => {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      sessionStorage.removeItem("accessToken");
      localStorage.removeItem("accessToken");
    }
  },

  getMe: () => apiClient.get("/auth/me"),

  updateProfile: (data) => apiClient.put("/auth/me", data),

  updateAvatar: (formData) =>
    apiClient.put("/auth/me/avatar", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  changePassword: (data) => apiClient.put("/auth/me/password", data),

  forgotPassword: (email) =>
    apiClient.post("/auth/forgot-password", { email }),

  resetPassword: (token, data) =>
    apiClient.post(`/auth/reset-password/${token}`, data),

  /** Verify email from the token in the emailed link */
  verifyEmail: (token) => apiClient.get(`/auth/verify-email/${token}`),

  /** Resend verification email — public (pass email) or authenticated (no body) */
  resendVerification: (email) =>
    email
      ? apiClient.post("/auth/resend-verification", { email })
      : apiClient.post("/auth/resend-verification/me"),
  /** Send OTP to donor email for editing bank details */
  sendBankEditOtp: () => apiClient.post("/auth/bank-edit-otp"),
  verifyBankEditOtp: (otp) => apiClient.post("/auth/bank-edit-otp/verify", { otp }),

  /** Save donor bank credentials */
  saveBankDetails: (data) => apiClient.post("/auth/bank-details", data),

  /** Send OTP for password change */
  sendChangePasswordOtp: () => apiClient.post("/auth/change-password-otp"),

  /** Forgot Password OTP Flow */
  sendForgotPasswordOtp: (email) => apiClient.post("/auth/forgot-password-otp", { email }),
  verifyForgotPasswordOtp: (email, otp) => apiClient.post("/auth/verify-forgot-password-otp", { email, otp }),
  resetPasswordWithOtp: (resetToken, password) => apiClient.post("/auth/reset-password-otp", { resetToken, password }),

  /** Contact Change Flows */
  requestCurrentContactOtps: () => apiClient.post("/auth/contact-change/request-current-otps"),
  verifyCurrentContactOtps: (data) => apiClient.post("/auth/contact-change/verify-current-otps", data),
  sendCurrentEmailOtp: () => apiClient.post("/auth/contact-change/send-current-email-otp"),
  verifyCurrentEmailOtp: (code) => apiClient.post("/auth/contact-change/verify-current-email-otp", { code }),
  sendCurrentMobileOtp: () => apiClient.post("/auth/contact-change/send-current-mobile-otp"),
  verifyCurrentMobileOtp: (data) => apiClient.post("/auth/contact-change/verify-current-mobile-otp", data),
  sendNewContactOtps: (data) => apiClient.post("/auth/contact-change/send-new-otps", data),
  sendNewMobileOtp: (data) => apiClient.post("/auth/contact-change/send-new-mobile-otp", data),
  verifyNewMobileOtp: (data) => apiClient.post("/auth/contact-change/verify-new-mobile-otp", data),
  sendNewEmailOtp: (data) => apiClient.post("/auth/contact-change/send-new-email-otp", data),
  verifyNewEmailOtp: (data) => apiClient.post("/auth/contact-change/verify-new-email-otp", data),
  updateContactInfo: (data) => apiClient.put("/auth/contact-change/update", data),
};

