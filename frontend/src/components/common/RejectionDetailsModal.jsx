import { useState } from "react";
import { Modal } from "@components/ui/Modal.jsx";
import { format } from "date-fns";
import {
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
  CheckCircleIcon,
  ClockIcon,
  UserIcon,
  PhotoIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export function RejectionDetailsModal({ isOpen, onClose, claim }) {
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);

  if (!claim) return null;

  const isPickupRejection =
    claim.status === "rejected_at_pickup" || !!claim.pickupRejectionReason;
  const isDeliveryRejection =
    claim.status === "ngo_rejected" || !!claim.ngoRejectionReason;

  const formatReason = (r) => {
    if (!r) return "Food quality / safety rejection";
    const map = {
      spoiled_food: "Spoiled Food",
      food_spoiled: "Spoiled or Stale Food",
      damaged_during_transport: "Food Damaged During Transport",
      arrived_after_expiry: "Food Arrived After Expiry",
      wrong_quantity: "Wrong Quantity Delivered",
      packaging_damaged: "Packaging Damaged or Broken",
      other: "Other Quality Concern",
    };
    return map[r] || r.replace(/_/g, " ");
  };

  const rejectionTypeLabel = isPickupRejection
    ? "Pickup Rejection"
    : isDeliveryRejection
    ? "Delivery Rejection"
    : "Rejection Details";

  const rejectionReason = isPickupRejection
    ? formatReason(claim.pickupRejectionReason)
    : formatReason(claim.ngoRejectionReason);

  const rejectionComments = isPickupRejection
    ? claim.pickupRejectionComments
    : claim.ngoRejectionComments || claim.pickupRejectionComments;

  const rejectionTime =
    claim.pickupRejectionVerifiedAt ||
    claim.ngoInspectedAt ||
    claim.rejectedAt ||
    claim.updatedAt;

  const rejectionPhotoUrl =
    (typeof claim.pickupRejectionPhoto === "object" ? claim.pickupRejectionPhoto?.url : claim.pickupRejectionPhoto) ||
    (typeof claim.ngoRejectionPhoto === "object" ? claim.ngoRejectionPhoto?.url : claim.ngoRejectionPhoto) ||
    (typeof claim.rejectionPhoto === "object" ? claim.rejectionPhoto?.url : claim.rejectionPhoto) ||
    (typeof claim.deliveryProofImage === "object" ? claim.deliveryProofImage?.url : claim.deliveryProofImage);

  const rejectedBy = isPickupRejection
    ? `Delivery Agent: ${claim.volunteerId?.name || "Assigned Delivery Agent"}`
    : `Recipient Representative: ${claim.ngoId?.organizationName || claim.ngoId?.name || "Recipient Partner"}`;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Rejection Details"
        size="md"
        footer={
          <div className="flex items-center justify-end w-full">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#EFEAE2] transition-all cursor-pointer"
            >
              Close
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-xs sm:text-sm">
          {/* Top Header Card */}
          <div className="bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#A64D45]">
              <ShieldExclamationIcon className="w-5 h-5 flex-shrink-0" />
              <span className="font-serif font-bold text-sm tracking-tight">
                {rejectionTypeLabel}
              </span>
            </div>

            <p className="text-xs text-[#756F67] dark:text-dark-muted leading-relaxed">
              {isPickupRejection
                ? "The delivery agent inspected the donated food upon arrival at the donor's location and verified a quality rejection using the donor's 5-digit OTP."
                : "The recipient representative inspected the food upon delivery and verified a quality/safety rejection using the delivery agent's 5-digit OTP."}
            </p>
          </div>

          {/* Key Audit Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Reason */}
            <div className="bg-white dark:bg-dark-card p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] block">
                Primary Reason
              </span>
              <p className="font-serif font-bold text-sm text-[#A64D45] leading-snug">
                {rejectionReason}
              </p>
            </div>

            {/* Reporter */}
            <div className="bg-white dark:bg-dark-card p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] block">
                Inspected & Rejected By
              </span>
              <p className="font-semibold text-xs text-[#1F2420] dark:text-dark-text flex items-center gap-1.5">
                <UserIcon className="w-4 h-4 text-[#173D29] flex-shrink-0" />
                <span>{rejectedBy}</span>
              </p>
            </div>

            {/* Timestamp */}
            <div className="bg-white dark:bg-dark-card p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] block">
                Rejection Timestamp
              </span>
              <p className="font-semibold text-xs text-[#1F2420] dark:text-dark-text flex items-center gap-1.5">
                <ClockIcon className="w-4 h-4 text-[#173D29] flex-shrink-0" />
                <span>
                  {rejectionTime
                    ? format(new Date(rejectionTime), "dd MMM yyyy, hh:mm a")
                    : "N/A"}
                </span>
              </p>
            </div>

            {/* Verification Status */}
            <div className="bg-white dark:bg-dark-card p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] block">
                Security OTP Handover
              </span>
              <p className="font-semibold text-xs text-[#173D29] flex items-center gap-1.5">
                <CheckCircleIcon className="w-4 h-4 text-[#173D29] flex-shrink-0" />
                <span>5-Digit Rejection OTP Verified</span>
              </p>
            </div>
          </div>

          {/* Additional Comments */}
          {rejectionComments && (
            <div className="bg-white dark:bg-dark-card p-4 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] block">
                Inspection Comments & Notes
              </span>
              <p className="text-xs text-[#1F2420] dark:text-dark-text italic bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-lg border border-[#E8E2D8] dark:border-dark-border leading-relaxed">
                "{rejectionComments}"
              </p>
            </div>
          )}

          {/* Photo Proof Section (Only for Pickup Rejections when photo proof exists) */}
          {isPickupRejection && rejectionPhotoUrl && (
            <div className="bg-white dark:bg-dark-card p-4 rounded-xl border border-[#E8E2D8] dark:border-dark-border space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] flex items-center gap-1.5">
                <PhotoIcon className="w-4 h-4 text-[#173D29]" />
                Photo Proof of Spoilage / Damage
              </span>

              <div className="relative group rounded-xl overflow-hidden border border-[#E8E2D8] dark:border-dark-border aspect-video max-h-[220px]">
                <img
                  src={rejectionPhotoUrl}
                  alt="Rejection Proof"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-pointer"
                  onClick={() => setPhotoZoomOpen(true)}
                />
                <button
                  type="button"
                  onClick={() => setPhotoZoomOpen(true)}
                  className="absolute bottom-2.5 right-2.5 bg-[#1F2420]/80 hover:bg-[#1F2420] text-white text-xs px-3 py-1.5 rounded-lg font-semibold shadow-md transition-all cursor-pointer flex items-center gap-1"
                >
                  <PhotoIcon className="w-3.5 h-3.5 inline" />
                  View Full Image
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Photo Lightbox Popup Modal */}
      {photoZoomOpen && rejectionPhotoUrl && (
        <Modal
          isOpen={photoZoomOpen}
          onClose={() => setPhotoZoomOpen(false)}
          title="📸 Rejection Photo Proof"
          size="lg"
        >
          <div className="relative flex items-center justify-center p-2">
            <img
              src={rejectionPhotoUrl}
              alt="Full Rejection Proof"
              className="max-h-[75vh] w-auto object-contain rounded-xl shadow-lg border border-[#E8E2D8]"
            />
          </div>
        </Modal>
      )}
    </>
  );
}
