import { useState, useEffect } from "react";
import { Modal } from "@components/ui/Modal.jsx";

export function VolunteerPickupResponsibilityModal({
  isOpen,
  onClose,
  onConfirm,
  loading = false,
}) {
  const [agreed, setAgreed] = useState(false);

  // Reset agreement state whenever modal opens or closes
  useEffect(() => {
    if (!isOpen) {
      setAgreed(false);
    }
  }, [isOpen]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delivery Agent Pickup Responsibility"
      size="lg"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#EFEAE2] transition-all cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!agreed || loading}
            onClick={onConfirm}
            className="w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white bg-[#173D29] hover:bg-[#1E4631] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all cursor-pointer shadow-xs text-center"
          >
            {loading ? "Processing..." : "Accept Task"}
          </button>
        </div>
      }
    >
      <div className="space-y-3.5 text-xs text-[#1F2420] dark:text-dark-text">
        <p className="font-semibold text-[#1F2420] dark:text-dark-text">
          As a ResQBite delivery agent, you are responsible for inspecting food before pickup and transporting it safely to the recipient shelter.
        </p>

        {/* Before Pickup Checklist */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-3.5 space-y-1.5">
          <h4 className="font-serif font-bold text-[#173D29] dark:text-dark-text text-sm">
            Before Pickup Checklist:
          </h4>
          <ul className="list-disc list-inside space-y-1 text-[#756F67] dark:text-dark-muted font-medium">
            <li>You are strictly responsible for bringing food dishes if the food  needs to be containerized to be delivered and ensuring they are collected afterward.</li>
            <li>Inspect packaging for damage, leaks, or tampering.</li>
            <li>Verify food is free of unusual odor or visible spoilage.</li>
            <li>Confirm food quantity matches the listing details.</li>
          </ul>
        </div>

        {/* Unsafe Food Warning */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-3.5 space-y-1">
          <p className="font-serif font-bold text-[#173D29] dark:text-dark-text text-sm">
            If food is unsafe, spoiled, or tampered with:
          </p>
          <p className="font-medium text-[#756F67] dark:text-dark-muted">
            <strong className="text-[#173D29] dark:text-dark-text">DO NOT collect it.</strong> Reject the pickup on ResQBite and report the issue immediately.
          </p>
        </div>

        {/* Transport & Delivery Commitment */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-3.5 space-y-1">
          <p className="font-serif font-bold text-[#173D29] dark:text-dark-text text-sm">
            Transport & Delivery Commitment:
          </p>
          <p className="font-medium text-[#756F67] dark:text-dark-muted">
            Deliver promptly and handle carefully. Notify the recipient immediately if any unforeseen delay occurs.
          </p>
        </div>

        {/* Penalties & Account Suspension Policies */}
        <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-3.5 space-y-1.5">
          <h4 className="font-serif font-bold text-[#173D29] dark:text-dark-text text-sm flex items-center gap-1">
            <span>⚠️</span> Important Penalties & Suspension Policy:
          </h4>
          <ul className="list-disc list-inside space-y-1 text-xs text-[#756F67] dark:text-dark-muted font-medium leading-snug">
            <li>
              Delivery rejection by the recipient may result in an <strong className="text-[#1F2420] dark:text-dark-text">account flag</strong>.
            </li>
            <li>
              If food reaches its expiry time before delivery is completed, a <strong className="text-[#1F2420] dark:text-dark-text">7-day account suspension</strong> will occur.
            </li>
            <li>
              Repeated offences may lead to <strong className="text-[#1F2420] dark:text-dark-text">permanent account suspension</strong>.
            </li>
          </ul>
        </div>

        {/* Confirmation Checkbox */}
        <label className="flex items-center gap-2.5 pt-2 cursor-pointer group border-t border-[#E8E2D8] dark:border-dark-border">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="w-4 h-4 rounded border-[#E8E2D8] accent-[#173D29] focus:ring-[#173D29] flex-shrink-0 cursor-pointer"
          />
          <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text group-hover:text-[#173D29] transition-colors">
            I confirm that I will inspect the food and follow these safety guidelines.
          </span>
        </label>
      </div>
    </Modal>
  );
}
