import { useState, useEffect, useRef } from "react";
import { Modal } from "@components/ui/Modal.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Button } from "@components/ui/Button.jsx";
import { authService } from "@services/authService.js";
import { useAuth } from "@contexts/AuthContext.jsx";
import { BanknotesIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

export function DonorBankOnboardingModal({ isOpen, onClose, onSuccess, requireOtp = false }) {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  // OTP states
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const otpCooldownRef = useRef(null);
  const [otpError, setOtpError] = useState("");
  const [otpStatusMsg, setOtpStatusMsg] = useState("");

  const [form, setForm] = useState({
    accountHolderName: user?.name || "",
    accountNumber: "",
    confirmAccountNumber: "",
    ifscCode: "",
    upiId: "",
    otp: "",
  });
  const [error, setError] = useState("");

  const isOtpRequired = requireOtp || Boolean(user?.bankDetails?.accountNumber || user?.bankDetails?.verificationStatus);

  const startCooldown = () => {
    if (otpCooldownRef.current) clearInterval(otpCooldownRef.current);
    setOtpCooldown(60);
    otpCooldownRef.current = setInterval(() => {
      setOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(otpCooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (otpCooldownRef.current) clearInterval(otpCooldownRef.current);
    };
  }, []);

  const handleSendOtp = async () => {
    if (otpSending || otpCooldown > 0) return;
    setOtpSending(true);
    setOtpError("");
    setOtpStatusMsg("");
    try {
      await authService.sendBankEditOtp();
      setOtpSent(true);
      startCooldown();
      setOtpStatusMsg(otpSent ? "New OTP sent to your registered email." : "OTP sent to your registered email.");
    } catch (err) {
      setOtpError(err.response?.data?.message || "Failed to send OTP. Please try again.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpVerifying || !form.otp.trim()) return;
    if (form.otp.trim().length < 6) {
      return setOtpError("Please enter the complete 6-digit OTP.");
    }
    setOtpVerifying(true);
    setOtpError("");
    try {
      await authService.verifyBankEditOtp(form.otp.trim());
      setOtpVerified(true);
      setOtpStatusMsg("OTP verified successfully.");
    } catch (err) {
      setOtpError(err.response?.data?.message || "Invalid or expired OTP.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.accountHolderName.trim()) {
      return setError("Account holder name is required.");
    }
    if (!form.accountNumber.trim()) {
      return setError("Bank account number is required.");
    }
    if (form.accountNumber !== form.confirmAccountNumber) {
      return setError("Account numbers do not match.");
    }
    if (!form.ifscCode.trim()) {
      return setError("IFSC Code is required.");
    }
    if (isOtpRequired && !otpVerified) {
      return setOtpError("Please verify your OTP before saving bank details.");
    }
    if (!confirmed) {
      return setError("Please confirm that the bank account details belong to you.");
    }

    setLoading(true);
    try {
      const res = await authService.saveBankDetails({
        accountHolderName: form.accountHolderName.trim(),
        accountNumber: form.accountNumber.trim(),
        ifscCode: form.ifscCode.trim().toUpperCase(),
        upiId: form.upiId.trim(),
        otp: form.otp.trim(),
      });
      if (res.data?.data) {
        updateUser(res.data.data);
      }
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      const msg = (Array.isArray(apiErrors) && apiErrors.length > 0)
        ? apiErrors.join(". ")
        : (err.response?.data?.message || "Failed to save bank details.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isOtpRequired ? "Edit Bank Details for Food Payouts" : "Provide Bank Details for Food Payouts"}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3.5 bg-[#E5ECE7] dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl text-xs text-[#173D29] dark:text-dark-text">
          <BanknotesIcon className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#173D29]" />
          <div>
            <p className="font-semibold text-sm">ResQBite Internal Settlement Ledger</p>
            <p className="mt-0.5 text-[#756F67] dark:text-dark-muted">
              When recipients claim your paid food items, your earnings (95%) will be credited to the ResQBite internal ledger upon food delivery completion.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            label="Account Holder Name *"
            name="accountHolderName"
            value={form.accountHolderName}
            onChange={handleChange}
            placeholder="e.g. Srinivasa C"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Bank Account Number *"
              name="accountNumber"
              type="password"
              value={form.accountNumber}
              onChange={handleChange}
              placeholder="e.g. 123456789012"
              required
            />
            <Input
              label="Confirm Account Number *"
              name="confirmAccountNumber"
              value={form.confirmAccountNumber}
              onChange={handleChange}
              placeholder="Re-enter account number"
              required
            />
          </div>

          <Input
            label="IFSC Code *"
            name="ifscCode"
            value={form.ifscCode}
            onChange={handleChange}
            placeholder="e.g. SBIN0001234"
            className="uppercase"
            required
          />

          <Input
            label="UPI ID (Optional)"
            name="upiId"
            value={form.upiId}
            onChange={handleChange}
            placeholder="e.g. username@upi or 9876543210@ybl"
          />

          {isOtpRequired && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                  Email OTP *
                </label>
                {otpVerified && (
                  <span className="text-xs font-bold text-[#173D29] dark:text-emerald-400 bg-[#E5ECE7] dark:bg-dark-surface px-2.5 py-0.5 rounded-lg border border-[#C2D4C8] dark:border-dark-border">
                    ✓ Verified
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={6}
                  name="otp"
                  disabled={otpVerified}
                  value={form.otp}
                  onChange={(e) => {
                    handleChange({ target: { name: "otp", value: e.target.value.replace(/\D/g, "").slice(0, 6) } });
                    setOtpError("");
                  }}
                  placeholder="6-digit OTP"
                  className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all font-mono tracking-widest disabled:bg-gray-100 dark:disabled:bg-dark-surface disabled:opacity-75 text-center sm:text-left"
                />
                {!otpVerified && (
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpSending || otpCooldown > 0}
                      className={clsx(
                        "flex-1 sm:flex-initial px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer text-center",
                        "border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card text-[#173D29] dark:text-emerald-400 hover:bg-[#F2ECE4] dark:hover:bg-dark-border/50",
                        (otpSending || otpCooldown > 0) && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      {otpSending
                        ? (otpSent ? "Resending…" : "Sending…")
                        : (otpSent
                            ? (otpCooldown > 0 ? `Resend (${otpCooldown}s)` : "Resend")
                            : "Send")}
                    </button>
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={otpVerifying || !form.otp || form.otp.length < 6}
                      className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-xs text-center"
                    >
                      {otpVerifying ? "Verifying…" : "Verify"}
                    </button>
                  </div>
                )}
              </div>
              {otpError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">{otpError}</p>
              )}
              {otpStatusMsg && !otpVerified && (
                <p className="text-[11px] text-[#173D29] dark:text-emerald-400 font-medium">{otpStatusMsg}</p>
              )}
            </div>
          )}

          <div className="flex items-start gap-2 pt-2">
            <input
              type="checkbox"
              id="confirmBank"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 rounded text-[#173D29] focus:ring-[#173D29]"
            />
            <label htmlFor="confirmBank" className="text-xs text-[#1F2420] dark:text-dark-text font-medium leading-tight">
              I confirm that the bank account details provided by me are correct and belong to me.
            </label>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#E8E2D8] dark:border-dark-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading} className="w-full sm:w-auto justify-center">
              Cancel
            </Button>
            <Button type="submit" loading={loading} disabled={isOtpRequired && !otpVerified} className="w-full sm:w-auto justify-center">
              Save Bank Details
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
