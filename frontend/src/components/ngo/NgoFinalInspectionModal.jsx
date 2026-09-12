import { useState, useEffect } from "react";
import { Modal } from "@components/ui/Modal.jsx";
import { Select } from "@components/ui/Select.jsx";
import { Input } from "@components/ui/Input.jsx";
import clsx from "clsx";

export function NgoFinalInspectionModal({
  isOpen,
  onClose,
  onAccept,
  onReject,
  loading = false,
  deliveryOtp,
}) {
  const [acceptOption, setAcceptOption] = useState("yes"); // "yes" | "no"
  const [reason, setReason] = useState("food_spoiled");
  const [otherReason, setOtherReason] = useState("");
  const [rejectionOtp, setRejectionOtp] = useState("");
  const [modalError, setModalError] = useState("");

  const resetState = () => {
    setAcceptOption("yes");
    setReason("food_spoiled");
    setOtherReason("");
    setRejectionOtp("");
    setModalError("");
  };

  useEffect(() => {
    if (!isOpen) {
      resetState();
    }
  }, [isOpen]);

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setModalError("");

    if (acceptOption === "yes") {
      onAccept();
    } else {
      if (reason === "other" && !otherReason.trim()) {
        setModalError("Please specify the other rejection reason.");
        return;
      }
      if (!rejectionOtp || rejectionOtp.trim().length !== 5) {
        setModalError("Please enter a valid 5-digit Delivery Rejection OTP from the volunteer.");
        return;
      }
      const finalReason = reason === "other" ? `other: ${otherReason.trim()}` : reason;
      onReject({ reason: finalReason, rejectionOtp: rejectionOtp.trim() });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Accept Food Verification"
      size="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 w-full">
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#EFEAE2] transition-all cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className={clsx(
              "w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed text-center",
              acceptOption === "yes"
                ? "bg-[#173D29] hover:bg-[#1E4631]"
                : "bg-[#A64D45] hover:bg-[#1E4631]"
            )}
          >
            {loading
              ? "Processing..."
              : acceptOption === "yes"
              ? "Confirm & Reveal Delivery OTP"
              : "Confirm Rejection"}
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
        {/* Accept Food Radio Question */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-4 space-y-3">
          <label className="block font-serif font-bold text-sm text-[#1F2420] dark:text-dark-text">
            Accept Food Donation?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={clsx(
                "flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all",
                acceptOption === "yes"
                  ? "bg-white dark:bg-dark-card border-[#173D29] text-[#173D29] shadow-xs font-semibold"
                  : "bg-transparent border-[#E8E2D8] dark:border-dark-border text-[#756F67] hover:bg-white/60"
              )}
            >
              <input
                type="radio"
                name="acceptOption"
                value="yes"
                checked={acceptOption === "yes"}
                onChange={() => setAcceptOption("yes")}
                className="w-4 h-4 accent-[#173D29]"
              />
              <span className="text-xs">Yes (Accept Delivery)</span>
            </label>

            <label
              className={clsx(
                "flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all",
                acceptOption === "no"
                  ? "bg-white dark:bg-dark-card border-[#A64D45] text-[#A64D45] shadow-xs font-semibold"
                  : "bg-transparent border-[#E8E2D8] dark:border-dark-border text-[#756F67] hover:bg-white/60"
              )}
            >
              <input
                type="radio"
                name="acceptOption"
                value="no"
                checked={acceptOption === "no"}
                onChange={() => setAcceptOption("no")}
                className="w-4 h-4 accent-[#A64D45]"
              />
              <span className="text-xs">No (Reject Delivery)</span>
            </label>
          </div>
        </div>

        {/* Dynamic Content based on Radio Selection */}
        {acceptOption === "yes" ? (
          <div className="p-3 bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl text-xs text-[#756F67] dark:text-dark-muted leading-relaxed animate-fade-up">
            Confirming will accept the food donation and reveal your <strong>5-digit Delivery OTP</strong> to provide to the delivery agent.
          </div>
        ) : (
          <div className="space-y-4 animate-fade-up text-xs sm:text-sm">
            <p className="text-xs text-[#A64D45] font-medium leading-relaxed">
              Please select the rejection reason and ask the delivery agent for their <strong>5-digit Rejection OTP</strong>.
            </p>

            <Select
              label="Rejection Reason *"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            >
              <option value="food_spoiled">Food spoiled or unsafe for consumption</option>
              <option value="damaged_during_transport">Food damaged during transport</option>
              <option value="arrived_after_expiry">Food arrived after expiry due to delay</option>
              <option value="wrong_quantity">Wrong quantity delivered</option>
              <option value="packaging_damaged">Packaging damaged or broken</option>
              <option value="other">Other reason</option>
            </Select>

            {reason === "other" && (
              <Input
                label="Specify Other Reason *"
                placeholder="Enter specific rejection reason..."
                value={otherReason}
                onChange={(e) => setOtherReason(e.target.value)}
                required
              />
            )}

            <Input
              label="5-Digit Delivery Rejection OTP *"
              placeholder="Enter 5-digit OTP from delivery agent"
              maxLength={5}
              value={rejectionOtp}
              onChange={(e) => setRejectionOtp(e.target.value)}
              hint="Ask the delivery agent for their 5-digit Delivery Rejection OTP to confirm rejection."
              required
            />
          </div>
        )}
      </form>
    </Modal>
  );
}
