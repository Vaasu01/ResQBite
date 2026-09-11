import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { authService } from "@services/authService.js";
import { Input } from "@components/ui/Input.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function ForgotPasswordPage() {
  // Step 1: Email & OTP -> Step 2: New Password -> Step 3: Success
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const cooldownRef = useRef(null);

  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newPasswordError, setNewPasswordError] = useState("");
  const [resetting, setResetting] = useState(false);

  const [serverError, setServerError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  const startCooldown = () => {
    setCooldown(60);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(cooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendOtp = async () => {
    if (!email.trim() || !email.includes("@")) {
      setServerError("Please enter a valid email address.");
      return;
    }
    if (sendingOtp || cooldown > 0) return;

    setSendingOtp(true);
    setServerError("");
    try {
      await authService.sendForgotPasswordOtp(email.trim().toLowerCase());
      setOtpSent(true);
      startCooldown();
    } catch (err) {
      setServerError(err.response?.data?.message || "Failed to send OTP. Please try again.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!otp.trim() || otp.trim().length < 6) {
      setServerError("Please enter the 6-digit OTP sent to your email.");
      return;
    }

    setVerifyingOtp(true);
    setServerError("");
    try {
      const res = await authService.verifyForgotPasswordOtp(email.trim().toLowerCase(), otp.trim());
      const token = res.data?.data?.resetToken;
      if (token) {
        setResetToken(token);
        setStep(2);
      } else {
        setServerError("Failed to verify OTP. Please try again.");
      }
    } catch (err) {
      setServerError(err.response?.data?.message || "Invalid or expired OTP. Please try again.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResetPassword = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setServerError("");
    setNewPasswordError("");

    if (newPassword.length < 8) {
      setNewPasswordError("Password must be at least 8 characters long.");
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setNewPasswordError("Password must contain at least one uppercase letter.");
      return;
    }
    if (!/[a-z]/.test(newPassword)) {
      setNewPasswordError("Password must contain at least one lowercase letter.");
      return;
    }
    if (!/\d/.test(newPassword)) {
      setNewPasswordError("Password must contain at least one number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setServerError("Passwords do not match.");
      return;
    }

    setResetting(true);
    try {
      await authService.resetPasswordWithOtp(resetToken, newPassword);
      setSuccessMsg("Your password has been reset successfully. You can now sign in with your new password.");
      setStep(3);
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      const msg = (Array.isArray(apiErrors) && apiErrors.length > 0)
        ? apiErrors.join(". ")
        : err.response?.data?.message || "Failed to reset password. Please try again.";
      if (msg.toLowerCase().includes("previous password") || msg.toLowerCase().includes("same as")) {
        setNewPasswordError("Avoid previous passwords. Please choose a new password.");
      } else {
        setServerError(msg);
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex items-center justify-center p-4 sm:p-6 transition-colors duration-200">
      <div className="w-full max-w-md">
        {/* Brand Area */}
        <div className="text-center mb-8">
          <img src="/favicon.svg" alt="ResQBite" className="w-12 h-12 mx-auto mb-3 object-contain" />
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#173D29] dark:text-dark-text tracking-tight">
            ResQBite
          </h1>
          <p className="text-[#756F67] dark:text-dark-muted text-sm mt-1.5 font-medium">
            Turning Surplus into Sustenance
          </p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-dark-card rounded-2xl shadow-xs border border-[#E8E2D8] dark:border-dark-border p-5 sm:p-10">
          {step === 3 ? (
            <div className="text-center py-2">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[#E5ECE7] dark:bg-emerald-950/40 text-[#173D29] dark:text-emerald-400 flex items-center justify-center text-2xl font-bold">
                ✓
              </div>
              <h3 className="text-xl font-bold text-[#1F2420] dark:text-dark-text mb-2">Password Reset Successful</h3>
              <p className="text-sm text-[#756F67] dark:text-dark-muted mb-6 font-medium leading-relaxed">
                {successMsg}
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center w-full h-11 px-4 py-2.5 rounded-xl bg-[#173D29] text-white font-semibold text-sm hover:bg-[#1E4631] transition-all shadow-xs"
              >
                Sign In Now
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-[#1F2420] dark:text-dark-text mb-2 tracking-tight">
                {step === 1 ? "Forgot Password" : "Create New Password"}
              </h2>
              <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mb-6 font-medium">
                {step === 1
                  ? "Enter your account email to receive a 6-digit verification OTP."
                  : "Enter and confirm your new password below."}
              </p>

              {serverError && (
                <Alert type="error" message={serverError} className="mb-5" onDismiss={() => setServerError("")} />
              )}

              {step === 1 && (
                <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                      Email address *
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        disabled={otpSent}
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none disabled:bg-gray-100 dark:disabled:bg-dark-surface font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp || cooldown > 0 || !email}
                        className={clsx(
                          "w-full sm:w-auto px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#C2D4C8] transition-all whitespace-nowrap cursor-pointer shadow-xs text-center justify-center flex items-center",
                          "bg-white dark:bg-dark-card text-[#173D29] hover:bg-[#E5ECE7]",
                          (sendingOtp || cooldown > 0 || !email) && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {sendingOtp
                          ? "Sending…"
                          : cooldown > 0
                          ? `Resend (${cooldown}s)`
                          : otpSent
                          ? "Resend"
                          : "Send OTP"}
                      </button>
                    </div>
                  </div>

                  {otpSent && (
                    <div className="pt-1 animate-fade-up">
                      <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                        6-Digit OTP *
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        required
                        placeholder="Enter 6-digit OTP"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="w-full px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest text-center border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none"
                      />
                    </div>
                  )}

                  {otpSent && (
                    <button
                      type="submit"
                      disabled={verifyingOtp || !otp || otp.length < 6}
                      className="w-full h-11 px-4 py-2.5 rounded-xl bg-[#173D29] text-white font-semibold text-sm hover:bg-[#1E4631] transition-all shadow-xs cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
                    >
                      {verifyingOtp ? "Verifying…" : "Continue"}
                    </button>
                  )}
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                  <Input
                    id="newPassword"
                    label="New Password *"
                    type="password"
                    required
                    placeholder="••••••••"
                    hint="Min 8 characters, 1 uppercase, 1 lowercase, 1 number"
                    value={newPassword}
                    error={newPasswordError}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setNewPasswordError("");
                      setServerError("");
                    }}
                  />
                  <Input
                    id="confirmPassword"
                    label="Confirm New Password *"
                    type="password"
                    required
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={resetting || !newPassword || !confirmPassword}
                    className="w-full h-11 px-4 py-2.5 rounded-xl bg-[#173D29] text-white font-semibold text-sm hover:bg-[#1E4631] transition-all shadow-xs cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
                  >
                    {resetting ? "Resetting…" : "Change Password"}
                  </button>
                </form>
              )}

              <p className="text-center text-sm text-[#756F67] dark:text-dark-muted mt-6 font-medium">
                <Link to="/login" className="text-[#173D29] dark:text-dark-text font-bold hover:underline transition-colors">
                  ← Back to sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

