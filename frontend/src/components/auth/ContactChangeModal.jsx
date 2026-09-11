import { useState, useEffect, useRef } from "react";
import { Modal } from "@components/ui/Modal.jsx";
import { Button } from "@components/ui/Button.jsx";
import { authService } from "@services/authService.js";
import { useAuth } from "@contexts/AuthContext.jsx";
import { ShieldCheckIcon, CheckCircleIcon, EnvelopeIcon, PhoneIcon } from "@heroicons/react/24/outline";

export function ContactChangeModal({ isOpen, onClose, onSuccess }) {
  const { user, updateUser } = useAuth();

  // Phase 1: Verify current account | Phase 2: Enter & verify new details
  const [phase, setPhase] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Token created after phase 1 verification
  const [contactChangeToken, setContactChangeToken] = useState("");

  // ─── Phase 1 State (Current Account Verification) ──────────────────────────
  // Current Email OTP
  const [curEmailOtp, setCurEmailOtp] = useState("");
  const [curEmailOtpSent, setCurEmailOtpSent] = useState(false);
  const [curEmailSending, setCurEmailSending] = useState(false);
  const [curEmailVerifying, setCurEmailVerifying] = useState(false);
  const [curEmailVerified, setCurEmailVerified] = useState(false);
  const [curEmailCooldown, setCurEmailCooldown] = useState(0);
  const [curEmailError, setCurEmailError] = useState("");
  const curEmailTimerRef = useRef(null);

  // Current Mobile OTP
  const [curMobileOtp, setCurMobileOtp] = useState("");
  const [curMobileVerificationId, setCurMobileVerificationId] = useState(null);
  const [curMobileOtpSent, setCurMobileOtpSent] = useState(false);
  const [curMobileSending, setCurMobileSending] = useState(false);
  const [curMobileVerifying, setCurMobileVerifying] = useState(false);
  const [curMobileVerified, setCurMobileVerified] = useState(!user?.phone); // auto-verified if no phone
  const [curMobileCooldown, setCurMobileCooldown] = useState(0);
  const [curMobileError, setCurMobileError] = useState("");
  const curMobileTimerRef = useRef(null);

  // ─── Phase 2 State (New Contact Details) ───────────────────────────────────
  // New Mobile
  const [newMobile, setNewMobile] = useState("");
  const [newMobileOtp, setNewMobileOtp] = useState("");
  const [newMobileVerificationId, setNewMobileVerificationId] = useState(null);
  const [newMobileOtpSent, setNewMobileOtpSent] = useState(false);
  const [newMobileSending, setNewMobileSending] = useState(false);
  const [newMobileVerifying, setNewMobileVerifying] = useState(false);
  const [newMobileVerified, setNewMobileVerified] = useState(false);
  const [newMobileCooldown, setNewMobileCooldown] = useState(0);
  const [newMobileError, setNewMobileError] = useState("");
  const newMobileTimerRef = useRef(null);

  // New Email
  const [newEmail, setNewEmail] = useState("");
  const [newEmailOtp, setNewEmailOtp] = useState("");
  const [newEmailOtpSent, setNewEmailOtpSent] = useState(false);
  const [newEmailSending, setNewEmailSending] = useState(false);
  const [newEmailVerifying, setNewEmailVerifying] = useState(false);
  const [newEmailVerified, setNewEmailVerified] = useState(false);
  const [newEmailCooldown, setNewEmailCooldown] = useState(0);
  const [newEmailError, setNewEmailError] = useState("");
  const newEmailTimerRef = useRef(null);

  // Cleanup timers
  const clearAllTimers = () => {
    if (curEmailTimerRef.current) clearInterval(curEmailTimerRef.current);
    if (curMobileTimerRef.current) clearInterval(curMobileTimerRef.current);
    if (newMobileTimerRef.current) clearInterval(newMobileTimerRef.current);
    if (newEmailTimerRef.current) clearInterval(newEmailTimerRef.current);
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  const resetAll = () => {
    clearAllTimers();
    setPhase(1);
    setSubmitting(false);
    setErrorMsg("");
    setSuccessMsg("");
    setContactChangeToken("");

    setCurEmailOtp("");
    setCurEmailOtpSent(false);
    setCurEmailSending(false);
    setCurEmailVerifying(false);
    setCurEmailVerified(false);
    setCurEmailCooldown(0);
    setCurEmailError("");

    setCurMobileOtp("");
    setCurMobileVerificationId(null);
    setCurMobileOtpSent(false);
    setCurMobileSending(false);
    setCurMobileVerifying(false);
    setCurMobileVerified(!user?.phone);
    setCurMobileCooldown(0);
    setCurMobileError("");

    setNewMobile("");
    setNewMobileOtp("");
    setNewMobileVerificationId(null);
    setNewMobileOtpSent(false);
    setNewMobileSending(false);
    setNewMobileVerifying(false);
    setNewMobileVerified(false);
    setNewMobileCooldown(0);
    setNewMobileError("");

    setNewEmail("");
    setNewEmailOtp("");
    setNewEmailOtpSent(false);
    setNewEmailSending(false);
    setNewEmailVerifying(false);
    setNewEmailVerified(false);
    setNewEmailCooldown(0);
    setNewEmailError("");
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  // ─── Phase 1 Handlers ──────────────────────────────────────────────────────
  const startTimer = (setter, ref) => {
    setter(60);
    if (ref.current) clearInterval(ref.current);
    ref.current = setInterval(() => {
      setter((prev) => {
        if (prev <= 1) {
          clearInterval(ref.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendCurEmailOtp = async () => {
    if (curEmailSending || curEmailCooldown > 0) return;
    setCurEmailSending(true);
    setCurEmailError("");
    try {
      await authService.sendCurrentEmailOtp();
      setCurEmailOtpSent(true);
      startTimer(setCurEmailCooldown, curEmailTimerRef);
    } catch (err) {
      setCurEmailError(err.response?.data?.message || "Failed to send OTP to current email.");
    } finally {
      setCurEmailSending(false);
    }
  };

  const handleVerifyCurEmailOtp = async () => {
    if (!curEmailOtp.trim() || curEmailVerifying) return;
    setCurEmailVerifying(true);
    setCurEmailError("");
    try {
      const res = await authService.verifyCurrentEmailOtp(curEmailOtp.trim());
      setCurEmailVerified(true);
      if (res.data?.data?.contactChangeToken) {
        setContactChangeToken(res.data.data.contactChangeToken);
      }
    } catch (err) {
      setCurEmailError(err.response?.data?.message || "Invalid or expired email OTP.");
    } finally {
      setCurEmailVerifying(false);
    }
  };

  const handleSendCurMobileOtp = async () => {
    if (curMobileSending || curMobileCooldown > 0) return;
    setCurMobileSending(true);
    setCurMobileError("");
    try {
      const res = await authService.sendCurrentMobileOtp();
      if (res.data?.data?.phoneVerificationId) {
        setCurMobileVerificationId(res.data.data.phoneVerificationId);
      }
      setCurMobileOtpSent(true);
      startTimer(setCurMobileCooldown, curMobileTimerRef);
    } catch (err) {
      setCurMobileError(err.response?.data?.message || "Failed to send OTP to current mobile.");
    } finally {
      setCurMobileSending(false);
    }
  };

  const handleVerifyCurMobileOtp = async () => {
    if (!curMobileOtp.trim() || curMobileVerifying) return;
    setCurMobileVerifying(true);
    setCurMobileError("");
    try {
      const res = await authService.verifyCurrentMobileOtp({
        phoneVerificationId: curMobileVerificationId,
        phoneCode: curMobileOtp.trim(),
      });
      setCurMobileVerified(true);
      if (res.data?.data?.contactChangeToken) {
        setContactChangeToken(res.data.data.contactChangeToken);
      }
    } catch (err) {
      setCurMobileError(err.response?.data?.message || "Invalid or expired mobile OTP.");
    } finally {
      setCurMobileVerifying(false);
    }
  };

  const canContinuePhase1 = curEmailVerified && (curMobileVerified || !user?.phone);

  const handleContinueToPhase2 = () => {
    if (!canContinuePhase1) return;
    setErrorMsg("");
    setPhase(2);
  };

  // ─── Phase 2 Handlers ──────────────────────────────────────────────────────
  const handleSendNewMobileOtp = async () => {
    if (newMobileSending || newMobileCooldown > 0) return;
    if (!newMobile.trim() || newMobile.trim().length < 10) {
      setNewMobileError("Please enter a valid 10-digit mobile number first.");
      return;
    }
    if (user?.phone && newMobile.trim() === user.phone) {
      setNewMobileError("New mobile number must be different from current mobile number.");
      return;
    }
    setNewMobileSending(true);
    setNewMobileError("");
    try {
      const res = await authService.sendNewMobileOtp({
        contactChangeToken,
        newPhone: newMobile.trim(),
      });
      if (res.data?.data?.phoneVerificationId) {
        setNewMobileVerificationId(res.data.data.phoneVerificationId);
      }
      setNewMobileOtpSent(true);
      startTimer(setNewMobileCooldown, newMobileTimerRef);
    } catch (err) {
      setNewMobileError(err.response?.data?.message || "Failed to send OTP to new mobile.");
    } finally {
      setNewMobileSending(false);
    }
  };

  const handleVerifyNewMobileOtp = async () => {
    if (!newMobileOtp.trim() || newMobileVerifying) return;
    setNewMobileVerifying(true);
    setNewMobileError("");
    try {
      await authService.verifyNewMobileOtp({
        contactChangeToken,
        newPhone: newMobile.trim(),
        phoneVerificationId: newMobileVerificationId,
        phoneCode: newMobileOtp.trim(),
      });
      setNewMobileVerified(true);
    } catch (err) {
      setNewMobileError(err.response?.data?.message || "Invalid or expired mobile OTP.");
    } finally {
      setNewMobileVerifying(false);
    }
  };

  const handleSendNewEmailOtp = async () => {
    if (newEmailSending || newEmailCooldown > 0) return;
    if (!newEmail.trim() || !newEmail.includes("@")) {
      setNewEmailError("Please enter a valid email address first.");
      return;
    }
    if (user?.email && newEmail.trim().toLowerCase() === user.email.toLowerCase()) {
      setNewEmailError("New email must be different from current email address.");
      return;
    }
    setNewEmailSending(true);
    setNewEmailError("");
    try {
      await authService.sendNewEmailOtp({
        contactChangeToken,
        newEmail: newEmail.trim(),
      });
      setNewEmailOtpSent(true);
      startTimer(setNewEmailCooldown, newEmailTimerRef);
    } catch (err) {
      setNewEmailError(err.response?.data?.message || "Failed to send OTP to new email.");
    } finally {
      setNewEmailSending(false);
    }
  };

  const handleVerifyNewEmailOtp = async () => {
    if (!newEmailOtp.trim() || newEmailVerifying) return;
    setNewEmailVerifying(true);
    setNewEmailError("");
    try {
      await authService.verifyNewEmailOtp({
        contactChangeToken,
        newEmail: newEmail.trim(),
        emailCode: newEmailOtp.trim(),
      });
      setNewEmailVerified(true);
    } catch (err) {
      setNewEmailError(err.response?.data?.message || "Invalid or expired email OTP.");
    } finally {
      setNewEmailVerifying(false);
    }
  };

  const canSubmitPhase2 = newMobileVerified && newEmailVerified;

  const handleSubmitFinal = async () => {
    if (!canSubmitPhase2 || submitting) return;
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await authService.updateContactInfo({
        contactChangeToken,
        newPhone: newMobile.trim(),
        newEmail: newEmail.trim(),
      });
      const updatedUser = res.data?.data;
      if (updatedUser) {
        updateUser(updatedUser);
      }
      setSuccessMsg("Contact information updated successfully!");
      setTimeout(() => {
        if (onSuccess) onSuccess();
        handleClose();
      }, 1000);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Failed to update contact details. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={phase === 1 ? "Verify Current Account" : "Update Mobile Number & Email"}
    >
      <div className="space-y-5">
        {/* Phase Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 px-3.5 py-2.5 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl text-xs font-semibold">
          <span className={phase === 1 ? "text-[#173D29] dark:text-emerald-400 font-bold" : "text-[#756F67] dark:text-dark-muted"}>
            1. Verify Current Account
          </span>
          <span className="text-[#C2D4C8] hidden sm:inline">→</span>
          <span className={phase === 2 ? "text-[#173D29] dark:text-emerald-400 font-bold" : "text-[#756F67] dark:text-dark-muted"}>
            2. Enter & Verify New Details
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            {successMsg}
          </div>
        )}

        {/* ── PHASE 1: Verify Current Account ──────────────────────────────── */}
        {phase === 1 && (
          <div className="space-y-4">
            <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
              To update your credentials, verify both your current registered email and mobile number.
            </p>

            {/* Current Email Block */}
            <div className="p-3.5 bg-[#FAF7F2] dark:bg-dark-surface/60 border border-[#E8E2D8] dark:border-dark-border rounded-xl space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-1.5 truncate min-w-0">
                  <EnvelopeIcon className="w-3.5 h-3.5 text-[#173D29] flex-shrink-0" />
                  <span className="flex-shrink-0">Current Email:</span> <span className="font-mono text-[#173D29] dark:text-emerald-400 font-bold truncate">{user?.email}</span>
                </span>
                {curEmailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-lg flex-shrink-0">
                    <CheckCircleIcon className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>

              {!curEmailVerified && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="6-digit OTP"
                      value={curEmailOtp}
                      disabled={curEmailVerified}
                      onChange={(e) => setCurEmailOtp(e.target.value.replace(/\D/g, ""))}
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold tracking-widest text-center border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendCurEmailOtp}
                        disabled={curEmailSending || curEmailCooldown > 0}
                        className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#C2D4C8] bg-white dark:bg-dark-card text-[#173D29] hover:bg-[#E5ECE7] transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {curEmailSending
                          ? "Sending…"
                          : curEmailCooldown > 0
                          ? `Resend (${curEmailCooldown}s)`
                          : curEmailOtpSent
                          ? "Resend"
                          : "Send"}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyCurEmailOtp}
                        disabled={curEmailVerifying || !curEmailOtp || curEmailOtp.length < 6}
                        className="flex-1 sm:flex-initial px-4 py-2 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {curEmailVerifying ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                  {curEmailError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">{curEmailError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Current Mobile Block */}
            <div className="p-3.5 bg-[#FAF7F2] dark:bg-dark-surface/60 border border-[#E8E2D8] dark:border-dark-border rounded-xl space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-1.5 truncate min-w-0">
                  <PhoneIcon className="w-3.5 h-3.5 text-[#173D29] flex-shrink-0" />
                  <span className="flex-shrink-0">Current Mobile:</span>{" "}
                  <span className="font-mono text-[#173D29] dark:text-emerald-400 font-bold truncate">
                    {user?.phone || "Not Registered"}
                  </span>
                </span>
                {curMobileVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-lg flex-shrink-0">
                    <CheckCircleIcon className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>

              {user?.phone && !curMobileVerified && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="Enter SMS OTP"
                      value={curMobileOtp}
                      disabled={curMobileVerified}
                      onChange={(e) => setCurMobileOtp(e.target.value.replace(/\D/g, ""))}
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold tracking-widest text-center border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendCurMobileOtp}
                        disabled={curMobileSending || curMobileCooldown > 0}
                        className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#C2D4C8] bg-white dark:bg-dark-card text-[#173D29] hover:bg-[#E5ECE7] transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {curMobileSending
                          ? "Sending…"
                          : curMobileCooldown > 0
                          ? `Resend (${curMobileCooldown}s)`
                          : curMobileOtpSent
                          ? "Resend"
                          : "Send"}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyCurMobileOtp}
                        disabled={curMobileVerifying || !curMobileOtp || curMobileOtp.length < 4}
                        className="flex-1 sm:flex-initial px-4 py-2 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {curMobileVerifying ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                  {curMobileError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">{curMobileError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions Phase 1 */}
            <div className="flex items-center justify-between pt-3 border-t border-[#EEEAE3] dark:border-dark-border">
              <Button type="button" variant="outline" size="sm" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleContinueToPhase2}
                disabled={!canContinuePhase1}
                className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold text-xs px-5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
              >
                Continue →
              </Button>
            </div>
          </div>
        )}

        {/* ── PHASE 2: Enter & Verify New Details ──────────────────────────── */}
        {phase === 2 && (
          <div className="space-y-4">
            <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
              Enter your new mobile number and email. Both must be verified with OTP before submitting.
            </p>

            {/* New Mobile Block */}
            <div className="p-3.5 bg-[#FAF7F2] dark:bg-dark-surface/60 border border-[#E8E2D8] dark:border-dark-border rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-1.5">
                  <PhoneIcon className="w-3.5 h-3.5 text-[#173D29]" />
                  New Mobile Number *
                </label>
                {newMobileVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-lg">
                    <CheckCircleIcon className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>

              <input
                type="tel"
                placeholder="e.g. 9876543210"
                value={newMobile}
                disabled={newMobileVerified}
                onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, ""))}
                className="w-full px-3 py-2 text-xs font-medium border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none disabled:bg-gray-100 dark:disabled:bg-dark-surface"
              />

              {!newMobileVerified && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="Enter SMS OTP"
                      value={newMobileOtp}
                      disabled={newMobileVerified}
                      onChange={(e) => setNewMobileOtp(e.target.value.replace(/\D/g, ""))}
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold tracking-widest text-center border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendNewMobileOtp}
                        disabled={newMobileSending || newMobileCooldown > 0 || !newMobile || newMobile.length < 10}
                        className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#C2D4C8] bg-white dark:bg-dark-card text-[#173D29] hover:bg-[#E5ECE7] transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {newMobileSending
                          ? "Sending…"
                          : newMobileCooldown > 0
                          ? `Resend (${newMobileCooldown}s)`
                          : newMobileOtpSent
                          ? "Resend"
                          : "Send"}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyNewMobileOtp}
                        disabled={newMobileVerifying || !newMobileOtp || newMobileOtp.length < 4}
                        className="flex-1 sm:flex-initial px-4 py-2 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {newMobileVerifying ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                  {newMobileError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">{newMobileError}</p>
                  )}
                </div>
              )}
            </div>

            {/* New Email Block */}
            <div className="p-3.5 bg-[#FAF7F2] dark:bg-dark-surface/60 border border-[#E8E2D8] dark:border-dark-border rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-1.5">
                  <EnvelopeIcon className="w-3.5 h-3.5 text-[#173D29]" />
                  New Email Address *
                </label>
                {newEmailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-lg">
                    <CheckCircleIcon className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>

              <input
                type="email"
                placeholder="e.g. newemail@domain.com"
                value={newEmail}
                disabled={newEmailVerified}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none disabled:bg-gray-100 dark:disabled:bg-dark-surface"
              />

              {!newEmailVerified && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="6-digit OTP"
                      value={newEmailOtp}
                      disabled={newEmailVerified}
                      onChange={(e) => setNewEmailOtp(e.target.value.replace(/\D/g, ""))}
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold tracking-widest text-center border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendNewEmailOtp}
                        disabled={newEmailSending || newEmailCooldown > 0 || !newEmail || !newEmail.includes("@")}
                        className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#C2D4C8] bg-white dark:bg-dark-card text-[#173D29] hover:bg-[#E5ECE7] transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {newEmailSending
                          ? "Sending…"
                          : newEmailCooldown > 0
                          ? `Resend (${newEmailCooldown}s)`
                          : newEmailOtpSent
                          ? "Resend"
                          : "Send"}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyNewEmailOtp}
                        disabled={newEmailVerifying || !newEmailOtp || newEmailOtp.length < 6}
                        className="flex-1 sm:flex-initial px-4 py-2 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                      >
                        {newEmailVerifying ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                  {newEmailError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">{newEmailError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions Phase 2 */}
            <div className="flex items-center justify-between pt-3 border-t border-[#EEEAE3] dark:border-dark-border">
              <Button type="button" variant="outline" size="sm" onClick={() => setPhase(1)} disabled={submitting}>
                ← Back
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSubmitFinal}
                disabled={!canSubmitPhase2 || submitting}
                className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold text-xs px-5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
              >
                {submitting ? "Updating…" : "Submit & Update"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

