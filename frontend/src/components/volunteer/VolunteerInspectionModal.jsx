import { useState, useEffect, useRef } from "react";
import { Modal } from "@components/ui/Modal.jsx";
import { Select } from "@components/ui/Select.jsx";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import clsx from "clsx";

export function VolunteerInspectionModal({
  isOpen,
  onClose,
  onAcceptPickup,
  onFoodRejected,
  onSendOtp,        // async (type: "pickup"|"rejection") => void — sends OTP to donor via API
  loading = false,
}) {
  const [acceptOption, setAcceptOption] = useState("yes");
  const [reason,       setReason]       = useState("spoiled_food");
  const [otherReason,  setOtherReason]  = useState("");
  const [photoFile,    setPhotoFile]    = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [modalError,   setModalError]   = useState("");

  // OTP step state
  const [otpSent,    setOtpSent]    = useState(false);  // true after OTP sent
  const [otpSending, setOtpSending] = useState(false);
  const [otpValue,   setOtpValue]   = useState("");
  const [cooldown,   setCooldown]   = useState(0);
  const cooldownRef = useRef(null);
  const sendingRef = useRef(false); // hard lock against double-tap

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

  const resetState = () => {
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    setAcceptOption("yes");
    setReason("spoiled_food");
    setOtherReason("");
    setPhotoFile(null);
    setPhotoPreview(null);
    setOtpSent(false);
    setOtpSending(false);
    setOtpValue("");
    setCooldown(0);
    setModalError("");
    sendingRef.current = false;
  };

  useEffect(() => {
    if (!isOpen) resetState();
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [isOpen]);

  const handleClose = () => { resetState(); onClose(); };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) { setPhotoFile(file); setPhotoPreview(URL.createObjectURL(file)); }
  };

  const handleSendOtp = async () => {
    if (sendingRef.current || cooldown > 0) return;
    sendingRef.current = true;
    setOtpSending(true);
    setModalError("");
    try {
      const type = acceptOption === "yes" ? "pickup" : "rejection";
      await onSendOtp(type);
      setOtpSent(true);
      startCooldown();
    } catch (err) {
      setModalError(err?.response?.data?.message || "Failed to send OTP. Please try again.");
    } finally {
      setOtpSending(false);
      sendingRef.current = false;
    }
  };

  const handleSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setModalError("");

    if (!otpSent) {
      setModalError("Please send the OTP to the donor first.");
      return;
    }
    if (!otpValue.trim()) {
      setModalError("Please enter the OTP the donor gave you.");
      return;
    }

    if (acceptOption === "yes") {
      onAcceptPickup(otpValue.trim());
    } else {
      if (reason === "other" && !otherReason.trim()) {
        setModalError("Please specify the other rejection reason."); return;
      }
      if (!photoFile) {
        setModalError("Photo proof of unsuitable food is required."); return;
      }
      const finalReason = reason === "other" ? `other: ${otherReason.trim()}` : reason;
      const formData = new FormData();
      formData.append("reason", finalReason);
      formData.append("photo", photoFile);
      formData.append("rejectionOtp", otpValue.trim());
      onFoodRejected(formData, resetState);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Pickup Verification"
      size="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 w-full">
          <button type="button" onClick={handleClose} disabled={loading || otpSending}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#EFEAE2] transition-all cursor-pointer text-center">
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={loading || otpSending || !otpSent || !otpValue.trim()}
            className={clsx("w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50 text-center",
              acceptOption === "yes" ? "bg-[#173D29] hover:bg-[#1E4631]" : "bg-[#A64D45] hover:bg-[#1E4631]")}>
            {loading ? "Processing…" : acceptOption === "yes" ? "Confirm Pickup" : "Confirm Rejection"}
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {modalError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
            {modalError}
          </div>
        )}
        {/* Accept / Reject choice */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-4 space-y-3">
          <label className="block font-serif font-bold text-sm text-[#1F2420] dark:text-dark-text">
            Accept Food Donation?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { val: "yes", label: "Yes (Accept Pickup)" },
              { val: "no",  label: "No (Reject Pickup)" },
            ].map(({ val, label }) => (
              <label key={val} className={clsx("flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all",
                acceptOption === val
                  ? `bg-white dark:bg-dark-card border-${val === "yes" ? "[#173D29]" : "[#A64D45]"} text-${val === "yes" ? "[#173D29]" : "[#A64D45]"} shadow-xs font-semibold`
                  : "bg-transparent border-[#E8E2D8] dark:border-dark-border text-[#756F67] hover:bg-white/60")}>
                <input type="radio" name="acceptOption" value={val}
                  checked={acceptOption === val}
                  onChange={() => { setAcceptOption(val); setOtpSent(false); setOtpValue(""); }}
                  className={`w-4 h-4 accent-${val === "yes" ? "[#173D29]" : "[#A64D45]"}`} />
                <span className="text-xs">{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Rejection-specific fields */}
        {acceptOption === "no" && (
          <div className="space-y-4 text-xs sm:text-sm">
            <Select label="Rejection Reason *" value={reason} onChange={(e) => setReason(e.target.value)} required>
              <option value="spoiled_food">Spoiled or Stale Food</option>
              <option value="tampered_packaging">Tampered or Damaged Packaging</option>
              <option value="leaking_containers">Leaking or Dirty Containers</option>
              <option value="foul_smell">Unusual or Foul Odor</option>
              <option value="wrong_quantity">Quantity Significantly Lower Than Listed</option>
              <option value="unsafe_temperature">Unsafe Temperature / Storage</option>
              <option value="other">Other Quality Concern</option>
            </Select>

            {reason === "other" && (
              <div>
                <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">Specify Other Reason *</label>
                <input type="text" placeholder="Enter specific rejection reason..."
                  value={otherReason} onChange={(e) => setOtherReason(e.target.value)} required
                  className="w-full px-3.5 py-2.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none" />
              </div>
            )}

            <div>
              {photoPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-[#E8E2D8] aspect-video">
                  <img src={photoPreview} alt="Rejection Proof" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                    className="absolute top-2 right-2 bg-[#A64D45] text-white text-xs px-2.5 py-1 rounded-lg font-semibold shadow-xs">
                    Change Photo
                  </button>
                </div>
              ) : (
                <PhotoUploadInput label="Photo Proof of Spoilage / Damage *"
                  onFileSelect={(file) => handlePhotoSelect({ target: { files: [file] } })}
                  hint="Drag & drop, browse files, or take photo with camera" />
              )}
            </div>
          </div>
        )}

        {/* OTP Step — send then enter */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={otpSending || loading || cooldown > 0}
            className={clsx(
              "w-full py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50",
              otpSent
                ? "bg-[#E5ECE7] text-[#173D29] border-[#C2D4C8] hover:bg-[#D8E4DC]"
                : "bg-white dark:bg-dark-card text-[#173D29] border-[#E8E2D8] hover:bg-[#E5ECE7]"
            )}
          >
            {otpSending
              ? "Sending OTP…"
              : cooldown > 0
              ? `Resend (${cooldown}s)`
              : otpSent
              ? "Resend"
              : "Send OTP"}
          </button>

          {otpSent && (
            <div>
              <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                Enter OTP given by donor *
              </label>
              <input
                type="text"
                maxLength={5}
                placeholder="e.g. 29415"
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value)}
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none text-center"
              />
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
