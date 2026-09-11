import { useEffect, useRef, useState } from "react";
import { ROLE_LABELS } from "@utils/constants.js";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@contexts/AuthContext.jsx";
import { authService } from "@services/authService.js";
import { Input } from "@components/ui/Input.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Card, CardHeader } from "@components/ui/Card.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { Badge } from "@components/ui/Badge.jsx";
import { Spinner } from "@components/ui/Spinner.jsx";
import {
  UserCircleIcon,
  CameraIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { FlagIcon as FlagIconSolid } from "@heroicons/react/24/solid";
import { format } from "date-fns";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import { DonorBankOnboardingModal } from "@components/auth/DonorBankOnboardingModal.jsx";
import { ContactChangeModal } from "@components/auth/ContactChangeModal.jsx";
import clsx from "clsx";

// ─── Validation schemas ────────────────────────────────────────────────────────

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  // phone is intentionally excluded — cannot be changed after registration
  organizationName: z.string().max(200).optional().or(z.literal("")),
  beneficiaryCapacity: z.union([z.string(), z.number()]).optional().or(z.literal("")),
  bio: z.string().max(500, "Bio must be at most 500 characters").optional().or(z.literal("")),
  website: z.string().url("Enter a valid URL").optional().or(z.literal("")),
});

const passwordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Minimum 8 characters")
      .regex(/[A-Z]/, "Must contain an uppercase letter")
      .regex(/[a-z]/, "Must contain a lowercase letter")
      .regex(/\d/, "Must contain a number"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

// ─── Role / status display helpers ────────────────────────────────────────────

const roleBadgeVariant = {
  admin: "red",
  donor: "orange",
  ngo: "blue",
  volunteer: "purple",
};

const statusBadgeVariant = {
  active: "green",
  pending: "yellow",
  suspended: "red",
  rejected: "red",
};

export default function ProfilePage() {
  const { user, updateUser, isEmailVerified, resendVerification } = useAuth();
  const [profileError, setProfileError] = useState("");
  const [pwError, setPwError] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [resendingSent, setResendingSent] = useState(false);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [capacityVal, setCapacityVal] = useState(user?.beneficiaryCapacity || 1);
  const [savingCapacity, setSavingCapacity] = useState(false);
  const [capacitySaved, setCapacitySaved] = useState(false);
  const [capacityError, setCapacityError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [resendError, setResendError] = useState("");
  const capacityTimerRef = useRef(null);
  const fileInputRef = useRef(null);

  // Change Password OTP states
  const [pwOtpStep, setPwOtpStep] = useState(false);
  const [pwOtp, setPwOtp] = useState("");
  const [pwOtpSent, setPwOtpSent] = useState(false);
  const [pwOtpSending, setPwOtpSending] = useState(false);
  const [pwOtpVerifying, setPwOtpVerifying] = useState(false);
  const [pwOtpCooldown, setPwOtpCooldown] = useState(0);
  const pwOtpCooldownRef = useRef(null);
  const [pwOtpStatusMsg, setPwOtpStatusMsg] = useState("");

  const startPwCooldown = () => {
    if (pwOtpCooldownRef.current) clearInterval(pwOtpCooldownRef.current);
    setPwOtpCooldown(60);
    pwOtpCooldownRef.current = setInterval(() => {
      setPwOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(pwOtpCooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (pwOtpCooldownRef.current) clearInterval(pwOtpCooldownRef.current);
    };
  }, []);

  // ─── Profile form ────────────────────────────────────────────────────────────
  const profileForm = useForm({ resolver: zodResolver(profileSchema) });
  const pwForm = useForm({ resolver: zodResolver(passwordSchema) });

  useEffect(() => {
    authService.getMe().then((res) => {
      if (res.data?.data) {
        updateUser(res.data.data);
      }
    }).catch(() => {});
  }, []);

  // Sync beneficiaryCapacity from user context
  useEffect(() => {
    if (user?.beneficiaryCapacity !== undefined) {
      setCapacityVal(user.beneficiaryCapacity || 1);
    }
  }, [user?.beneficiaryCapacity]);

  const handleCapacityChange = async (newVal) => {
    const num = Math.max(1, parseInt(newVal, 10) || 1);
    setCapacityVal(num);
    setSavingCapacity(true);
    setCapacitySaved(false);
    setCapacityError("");
    try {
      const res = await authService.updateProfile({ beneficiaryCapacity: num });
      if (res.data?.data) {
        updateUser(res.data.data);
      }
      setCapacitySaved(true);
      setTimeout(() => setCapacitySaved(false), 2500);
    } catch (err) {
      setCapacityError(err.response?.data?.message || "Failed to update beneficiary capacity.");
    } finally {
      setSavingCapacity(false);
    }
  };

  // Poll every 5 seconds so the volunteer's Red Flags row updates live.
  useEffect(() => {
    const interval = setInterval(() => {
      authService.getMe().then((res) => {
        if (res.data?.data) updateUser(res.data.data);
      }).catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [updateUser]);

  useEffect(() => {
    if (user) {
      profileForm.reset({
        name:             user.name             ?? "",
        organizationName: user.organizationName ?? "",
        beneficiaryCapacity: user.beneficiaryCapacity ?? "",
        bio:              user.bio              ?? "",
        website:          user.website          ?? "",
      });
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Profile save ────────────────────────────────────────────────────────────
  const onProfileSubmit = async (data) => {
    setProfileError("");
    // Strip empty optional strings
    const payload = Object.fromEntries(
      Object.entries(data).filter(([, v]) => v !== "" && v !== undefined)
    );
    try {
      const res = await authService.updateProfile(payload);
      updateUser(res.data.data);
    } catch (err) {
      const msg = err.response?.data?.message || "Update failed.";
      setProfileError(msg);
    }
  };

  // ─── Avatar upload ────────────────────────────────────────────────────────────
  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Local preview
    const objectUrl = URL.createObjectURL(file);
    setAvatarPreview(objectUrl);
    setAvatarError("");

    const formData = new FormData();
    formData.append("avatar", file);

    setAvatarUploading(true);
    try {
      const res = await authService.updateAvatar(formData);
      updateUser(res.data.data);
    } catch (err) {
      setAvatarPreview(null);
      setAvatarError(err.response?.data?.message || "Avatar upload failed.");
    } finally {
      setAvatarUploading(false);
      // Reset file input so the same file can be re-selected
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ─── Password change handlers ────────────────────────────────────────────────
  const handleProceedToPwOtp = async () => {
    setPwError("");
    setPwSuccess("");
    const valid = await pwForm.trigger(["newPassword", "confirmPassword"]);
    if (!valid) return;
    setPwOtpStep(true);
  };

  const handleSendPwOtp = async () => {
    if (pwOtpSending || pwOtpCooldown > 0) return;
    setPwOtpSending(true);
    setPwError("");
    setPwOtpStatusMsg("");
    try {
      await authService.sendChangePasswordOtp();
      setPwOtpSent(true);
      startPwCooldown();
      setPwOtpStatusMsg(pwOtpSent ? "New OTP sent to your registered email." : "OTP sent to your registered email.");
    } catch (err) {
      setPwError(err.response?.data?.message || "Failed to send OTP. Please try again.");
    } finally {
      setPwOtpSending(false);
    }
  };

  const handleVerifyAndChangePassword = async () => {
    setPwError("");
    if (!pwOtp || pwOtp.trim().length < 6) {
      setPwError("Please enter the complete 6-digit OTP.");
      return;
    }
    setPwOtpVerifying(true);
    try {
      const { newPassword, confirmPassword } = pwForm.getValues();
      await authService.changePassword({
        newPassword,
        confirmPassword,
        otp: pwOtp.trim(),
      });
      setPwSuccess("Password changed successfully.");
      setTimeout(() => setPwSuccess(""), 4000);
      pwForm.reset();
      setPwOtp("");
      setPwOtpStep(false);
      setPwOtpSent(false);
      setPwOtpStatusMsg("");
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid or expired OTP.";
      if (msg.toLowerCase().includes("previous password") || msg.toLowerCase().includes("same as")) {
        pwForm.setError("newPassword", { message: "Avoid previous passwords. Please choose a new password." });
      } else {
        setPwError(msg);
      }
    } finally {
      setPwOtpVerifying(false);
    }
  };

  // ─── Resend verification ──────────────────────────────────────────────────────
  const handleResendVerification = async () => {
    setResendError("");
    try {
      await resendVerification(); // uses authenticated /me endpoint
      setResendingSent(true);
    } catch (err) {
      setResendError(err.response?.data?.message || "Could not send verification email.");
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner size="lg" />
      </div>
    );
  }

  const displayAvatar = avatarPreview || user.avatar?.url;

  return (
    <div className="max-w-[780px] mx-auto space-y-6 pb-12 animate-fade-up">
      <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
        Profile Settings
      </h1>

      {/* ── Summary Card ──────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-7 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
        <div className="flex items-center gap-5 flex-wrap sm:flex-nowrap">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            {displayAvatar ? (
              <img
                src={displayAvatar}
                alt={user.name}
                className="w-20 h-20 rounded-full object-cover border-2 border-[#C2D4C8] dark:border-dark-border"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-[#E5ECE7] border border-[#C2D4C8] flex items-center justify-center text-[#1E4631]">
                <UserCircleIcon className="w-12 h-12" />
              </div>
            )}
            {/* Upload overlay */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarUploading}
              className="absolute inset-0 rounded-full bg-[#1F2420]/50 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity disabled:opacity-60 cursor-pointer"
              aria-label="Change profile photo"
            >
              {avatarUploading ? (
                <Spinner size="sm" className="text-white" />
              ) : (
                <CameraIcon className="w-6 h-6 text-white" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleAvatarChange}
              aria-label="Upload profile photo"
            />
            {avatarError && (
              <p className="text-xs text-red-600 font-medium mt-1 text-center">
                {avatarError}
              </p>
            )}
          </div>

          {/* Name + meta */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-[#1F2420] dark:text-dark-text truncate">{user.name}</h2>
            <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted truncate">{user.email}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[#E5ECE7] text-[#173D29] border border-[#C2D4C8]">
                {ROLE_LABELS[user.role] || user.role}
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold capitalize bg-[#FAF7F2] text-[#173D29] border border-[#E8E2D8]">
                {user.status}
              </span>
              {isEmailVerified ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold bg-[#FAF7F2] text-[#173D29] border border-[#E8E2D8]">
                  <CheckBadgeIcon className="w-3.5 h-3.5" />
                  Email Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold bg-[#FAF7F2] text-[#A98245] border border-[#E8E2D8]">
                  <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                  Email Unverified
                </span>
              )}
            </div>

            {/* Volunteer Driver Average Star Rating */}
            {user?.role === "volunteer" && (() => {
              const count = user.totalRatingsCount || 0;
              const avg = count > 0 && user.averageRating !== undefined ? user.averageRating : 0;
              const rounded = count > 0 ? Math.round(avg) : 0;
              return (
                <div className="mt-3 pt-2.5 border-t border-[#E8E2D8] dark:border-dark-border flex items-center gap-2">
                  <div className="flex items-center text-[#A98245] text-base">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <span key={star}>
                        {star <= rounded ? "★" : "☆"}
                      </span>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                    {avg.toFixed(1)}
                  </span>
                  <span className="text-xs font-medium text-[#756F67] dark:text-dark-muted">
                    ({count} {count === 1 ? "rating" : "total ratings"})
                  </span>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* ── Email verification notice ─────────────────────────────────────── */}
      {!isEmailVerified && (
        <Alert
          type="warning"
          title="Verify your email address"
          message={
            resendingSent
              ? "Verification email sent — check your inbox (and spam folder)."
              : "You must verify your email address to access all platform features."
          }
          onDismiss={resendingSent ? () => setResendingSent(false) : undefined}
        >
          {!resendingSent && (
            <button
              onClick={handleResendVerification}
              className="mt-2 text-xs font-semibold text-[#173D29] underline hover:text-[#1E4631] cursor-pointer"
            >
              Resend verification email
            </button>
          )}
          {resendError && (
            <p className="mt-2 text-xs text-red-600 font-medium">
              {resendError}
            </p>
          )}
        </Alert>
      )}

      {/* ── Bank Payout Details (Donor Role) ─────────────────────────────────── */}
      {user?.role === "donor" && (
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-7 shadow-[0_4px_16px_rgba(31,36,32,0.05)] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text">Bank Payout Information</h3>
              <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
                Bank account details for food donation settlements
              </p>
            </div>
          </div>

          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border rounded-xl text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">Account Holder:</span>
              <span className="font-semibold text-[#1F2420] dark:text-dark-text">{user.bankDetails?.accountHolderName || "Not Provided"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">Account Number:</span>
              <span className="font-semibold font-mono text-[#1F2420] dark:text-dark-text">{user.bankDetails?.accountNumberMasked || "XXXX XXXX"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">IFSC Code:</span>
              <span className="font-semibold font-mono text-[#1F2420] dark:text-dark-text uppercase">{user.bankDetails?.ifscCode || "Not Provided"}</span>
            </div>
            {user.bankDetails?.upiId && (
              <div className="flex items-center justify-between">
                <span className="text-[#756F67] dark:text-dark-muted font-medium">UPI ID:</span>
                <span className="font-semibold font-mono text-[#1F2420] dark:text-dark-text">{user.bankDetails.upiId}</span>
              </div>
            )}
          </div>

          <div className="pt-1">
            <Button
              size="sm"
              onClick={() => {
                setBankModalOpen(true);
              }}
              className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold text-xs transition-all shadow-xs cursor-pointer"
            >
              Edit Bank Details
            </Button>
          </div>

          <DonorBankOnboardingModal
            isOpen={bankModalOpen}
            onClose={() => setBankModalOpen(false)}
            requireOtp={true}
            onSuccess={() => {
              authService.getMe().then((res) => {
                if (res.data?.data) updateUser(res.data.data);
              }).catch(() => {});
            }}
          />
        </div>
      )}

      {/* ── Daily Beneficiary Capacity (Recipient / NGO Role) ────────────────────── */}
      {user?.role === "ngo" && (
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-7 shadow-[0_4px_16px_rgba(31,36,32,0.05)] space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text">Daily Beneficiary Capacity</h3>
              <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
                Set the daily beneficiary count for your organization. Adjusting auto-saves instantly.
              </p>
            </div>
            {savingCapacity && (
              <span className="text-xs text-[#173D29] font-semibold flex items-center gap-1">
                <Spinner size="xs" /> Saving...
              </span>
            )}
            {capacitySaved && (
              <span className="text-xs text-[#173D29] font-semibold flex items-center gap-1 animate-fade-in">
                <CheckCircleIcon className="w-4 h-4 text-[#173D29]" /> Saved ✓
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <div className="inline-flex items-center bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => handleCapacityChange(capacityVal - 1)}
                disabled={savingCapacity || capacityVal <= 1}
                className="w-10 h-10 rounded-lg bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border flex items-center justify-center font-bold text-lg text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:text-[#173D29] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer select-none"
                aria-label="Decrease capacity"
              >
                −
              </button>
              <input
                type="number"
                min="1"
                value={capacityVal}
                onChange={(e) => {
                  const raw = e.target.value;
                  const val = parseInt(raw, 10);
                  if (!isNaN(val) && val >= 1) {
                    setCapacityVal(val);
                    if (capacityTimerRef.current) clearTimeout(capacityTimerRef.current);
                    capacityTimerRef.current = setTimeout(() => {
                      handleCapacityChange(val);
                    }, 500);
                  } else if (raw === "") {
                    setCapacityVal("");
                  }
                }}
                onBlur={() => {
                  if (!capacityVal || capacityVal < 1) {
                    handleCapacityChange(1);
                  }
                }}
                className="w-20 text-center font-mono font-bold text-base text-[#1F2420] dark:text-dark-text bg-transparent border-0 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleCapacityChange(capacityVal + 1)}
                disabled={savingCapacity}
                className="w-10 h-10 rounded-lg bg-[#173D29] text-white flex items-center justify-center font-bold text-lg hover:bg-[#1E4631] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs select-none"
                aria-label="Increase capacity"
              >
                +
              </button>
            </div>
            <span className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
              beneficiaries / day
            </span>
          </div>
          {capacityError && (
            <p className="text-xs text-red-600 font-medium mt-1">
              {capacityError}
            </p>
          )}
        </div>
      )}

      {/* ── Change password ───────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-7 shadow-[0_4px_16px_rgba(31,36,32,0.05)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text">Change Password</h3>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
              Use a strong password with at least 8 characters
            </p>
          </div>
          <ShieldCheckIcon className="w-5 h-5 text-[#173D29]" />
        </div>

        {pwSuccess && (
          <Alert
            type="success"
            message={pwSuccess}
            className="mb-4"
            onDismiss={() => setPwSuccess("")}
          />
        )}
        {pwError && (
          <Alert
            type="error"
            message={pwError}
            className="mb-4"
            onDismiss={() => setPwError("")}
          />
        )}
        <form
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4"
          noValidate
        >
          <Input
            id="newPassword"
            label="New Password"
            type="password"
            required
            autoComplete="new-password"
            hint="Min 8 characters, one uppercase, one lowercase, one number"
            error={pwForm.formState.errors.newPassword?.message}
            {...pwForm.register("newPassword")}
          />
          <Input
            id="confirmPassword"
            label="Confirm New Password"
            type="password"
            required
            autoComplete="new-password"
            error={pwForm.formState.errors.confirmPassword?.message}
            {...pwForm.register("confirmPassword")}
          />

          {!pwOtpStep ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleProceedToPwOtp}
                className="inline-flex items-center justify-center px-5 h-[42px] rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold text-xs transition-all cursor-pointer shadow-xs"
              >
                Change Password
              </button>
            </div>
          ) : (
            <div className="pt-1 space-y-2">
              <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                Email OTP * (Sent to {user?.email})
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={6}
                  value={pwOtp}
                  onChange={(e) => {
                    setPwOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setPwError("");
                  }}
                  placeholder="6-digit OTP"
                  className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all font-mono tracking-widest text-center sm:text-left"
                />
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleSendPwOtp}
                    disabled={pwOtpSending || pwOtpCooldown > 0}
                    className={clsx(
                      "flex-1 sm:flex-initial px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer text-center",
                      "border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card text-[#173D29] dark:text-emerald-400 hover:bg-[#F2ECE4] dark:hover:bg-dark-border/50",
                      (pwOtpSending || pwOtpCooldown > 0) && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {pwOtpSending
                      ? (pwOtpSent ? "Resending…" : "Sending…")
                      : (pwOtpSent
                          ? (pwOtpCooldown > 0 ? `Resend (${pwOtpCooldown}s)` : "Resend")
                          : "Send")}
                  </button>
                  <button
                    type="button"
                    onClick={handleVerifyAndChangePassword}
                    disabled={pwOtpVerifying || !pwOtp || pwOtp.length < 6}
                    className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                  >
                    {pwOtpVerifying ? "Verifying…" : "Verify"}
                  </button>
                </div>
              </div>
              {pwOtpStatusMsg && (
                <p className="text-[11px] text-[#173D29] dark:text-emerald-400 font-medium">{pwOtpStatusMsg}</p>
              )}
            </div>
          )}
        </form>
      </div>

      {/* ── Account information ──────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text">Account Information</h3>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
              Your registered profile & contact details
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => setContactModalOpen(true)}
            className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold text-xs transition-all shadow-xs cursor-pointer"
          >
            Edit Mobile / Email
          </Button>
        </div>

        <div className="divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
            <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Email</span>
            <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono truncate min-w-0 text-right">{user.email}</span>
          </div>

          {user.phone && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Phone</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono truncate min-w-0 text-right">{user.phone}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
            <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Role</span>
            <span className="text-[#1E4631] font-semibold uppercase tracking-wider bg-[#E5ECE7] px-2.5 py-0.5 rounded-lg border border-[#C2D4C8] flex-shrink-0">
              {user.role}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
            <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Account Status</span>
            <span className="text-[#667052] font-semibold capitalize bg-[#FAF7F2] px-2.5 py-0.5 rounded-lg border border-[#EEEAE3] flex-shrink-0">
              {user.status}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
            <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Email Verified</span>
            <span className={clsx("font-semibold px-2.5 py-0.5 rounded-lg border flex-shrink-0", user.isEmailVerified ? "text-[#667052] bg-[#FAF7F2] border-[#EEEAE3]" : "text-[#A98245] bg-[#FAF7F2] border-[#EEEAE3]")}>
              {user.isEmailVerified ? "Yes ✓" : "No ⚠️"}
            </span>
          </div>

          {user.role === "volunteer" && (() => {
            const flagCount = Number(
              user.redFlagCount ??
              user.flagCount ??
              (typeof user.flags === "number" ? user.flags : null) ??
              (Array.isArray(user.flags) ? user.flags.length : null) ??
              (Array.isArray(user.redFlagHistory) ? user.redFlagHistory.length : 0)
            );
            const redCount = Math.min(5, Math.max(0, flagCount));
            const greenCount = 5 - redCount;

            return (
              <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
                <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Red Flags</span>
                <div className="flex items-center gap-1.5 flex-shrink-0" title={`${redCount} of 5 Red Flags`}>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span
                        key={i}
                        className={clsx(
                          "w-2 h-2 rounded-full inline-block",
                          i < redCount ? "bg-[#A64D45]" : "bg-[#EEEAE3] dark:bg-dark-border"
                        )}
                      />
                    ))}
                  </div>
                  <span className="font-semibold text-[#1F2420] dark:text-dark-text text-xs">{redCount}/5</span>
                </div>
              </div>
            );
          })()}

          {user.role === "ngo" && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Daily Beneficiary Capacity</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono truncate min-w-0 text-right">{user.beneficiaryCapacity || 1} beneficiaries</span>
            </div>
          )}

          {user.organizationName && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Organization</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold truncate min-w-0 text-right">{user.organizationName}</span>
            </div>
          )}

          {user.donorType && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Donor Type</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold capitalize flex-shrink-0">{user.donorType.replace(/_/g, " ")}</span>
            </div>
          )}

          {user.registrationNumber && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Reg. Number</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono truncate min-w-0 text-right">{user.registrationNumber}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors gap-3">
            <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Member Since</span>
            <span className="text-[#1F2420] dark:text-dark-text font-semibold truncate min-w-0 text-right">
              {user.createdAt ? format(new Date(user.createdAt), "dd MMMM yyyy") : "—"}
            </span>
          </div>

          {user.lastLoginAt && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors border-b-0 gap-3">
              <span className="text-[#756F67] dark:text-dark-muted font-medium flex-shrink-0">Last Login</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold truncate min-w-0 text-right">
                {format(new Date(user.lastLoginAt), "dd MMM yyyy, HH:mm")}
              </span>
            </div>
          )}
        </div>
      </div>

      <ContactChangeModal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        onSuccess={() => {
          authService.getMe().then((res) => {
            if (res.data?.data) updateUser(res.data.data);
          }).catch(() => {});
        }}
      />
    </div>
  );
}
