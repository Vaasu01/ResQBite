import { useEffect, useState, useCallback, useRef } from "react";
import { DEFAULT_NGO_CAPACITY } from "@utils/constants.js";
import { Link } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Button } from "@components/ui/Button.jsx";
import { Select } from "@components/ui/Select.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { Input } from "@components/ui/Input.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useForm } from "react-hook-form";
import { formatDistanceToNow, format } from "date-fns";
import { MapPinIcon, ClockIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function VolunteerDeliveriesPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [pickupError, setPickupError] = useState("");
  const [deliverError, setDeliverError] = useState("");
  const [statusFilter, setStatusFilter] = useState("in_progress");
  const [searchQuery, setSearchQuery] = useState("");
  const [pickupModal, setPickupModal] = useState({ open: false, claim: null });
  const [pickupOtpInput, setPickupOtpInput] = useState("");
  const [deliverModal, setDeliverModal] = useState({ open: false, id: null, claim: null });
  const [delivering, setDelivering] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [deliveryOtpSent, setDeliveryOtpSent] = useState(false);
  const [deliveryOtpSending, setDeliveryOtpSending] = useState(false);
  const [deliveryOtpCooldown, setDeliveryOtpCooldown] = useState(0);
  const deliveryOtpSendingRef = useRef(false);
  const deliveryOtpCooldownRef = useRef(null);

  const startDeliveryOtpCooldown = () => {
    setDeliveryOtpCooldown(60);
    if (deliveryOtpCooldownRef.current) clearInterval(deliveryOtpCooldownRef.current);
    deliveryOtpCooldownRef.current = setInterval(() => {
      setDeliveryOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(deliveryOtpCooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (deliveryOtpCooldownRef.current) clearInterval(deliveryOtpCooldownRef.current);
    };
  }, []);
  const [page, setPage] = useState(1);
  const limit = 12;
  const { register, handleSubmit, reset } = useForm();

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      let statusQuery = statusFilter;
      if (statusFilter === "in_progress") {
        statusQuery = "assigned,picked_up";
      } else if (statusFilter === "rejected") {
        statusQuery = "rejected_at_pickup,ngo_rejected,rejected";
      }
      const res = await claimService.getAll({ page: 1, limit: 200, status: statusQuery, sort: "createdAt:desc" });
      setClaims(res.data.data || []);
    } catch {
      setPageError("Failed to load deliveries.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  const filteredClaims = claims.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const title = (c.listingId?.title || "").toLowerCase();
    return title.includes(q);
  });

  const totalFiltered = filteredClaims.length;
  const totalPages = Math.ceil(totalFiltered / limit) || 1;
  const paginatedClaims = filteredClaims.slice((page - 1) * limit, page * limit);

  const handlePickupSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setPickupError("");
    const c = pickupModal.claim;
    if (!c) return;
    const expectedPickupOtp = c.pickupOtp;
    if (!expectedPickupOtp) {
      setPickupError("No Pickup OTP has been sent yet. Please send the OTP to the donor first.");
      return;
    }
    if (!pickupOtpInput || pickupOtpInput.trim() !== String(expectedPickupOtp).trim()) {
      setPickupError("Invalid Pickup OTP. Please ask the donor to check their latest email.");
      return;
    }

    setDelivering(true);
    try {
      await claimService.markPickedUp(c._id);
      setPickupModal({ open: false, claim: null });
      setPickupOtpInput("");
      fetchClaims();
    } catch (err) {
      setPickupError(err.response?.data?.message || "Pickup update failed.");
    } finally {
      setDelivering(false);
    }
  };

  const handleDeliver = async (data) => {
    setDeliverError("");
    const c = deliverModal.claim || claims.find((item) => item._id === deliverModal.id);
    const expectedDeliveryOtp = c?.deliveryOtp;
    if (!expectedDeliveryOtp) {
      setDeliverError("No OTP has been sent yet. Please send the OTP to the recipient first.");
      return;
    }
    if (!data.deliveryOtp || data.deliveryOtp.trim() !== String(expectedDeliveryOtp).trim()) {
      setDeliverError("Invalid Delivery OTP. Please ask the recipient to read you the correct code.");
      return;
    }

    const maxBen = (typeof c?.ngoId === "object" ? c?.ngoId?.beneficiaryCapacity : null) || DEFAULT_NGO_CAPACITY;
    const benCount = parseInt(data.actualBeneficiaries, 10);
    if (!data.actualBeneficiaries || isNaN(benCount) || benCount < 1) {
      setDeliverError("Please enter valid estimated beneficiaries served.");
      return;
    }
    if (benCount > maxBen) {
      setDeliverError(`Estimated beneficiaries cannot exceed ${maxBen} (recipient's registered daily capacity).`);
      return;
    }

    setDelivering(true);
    try {
      const formData = new FormData();
      if (data.actualBeneficiaries) formData.append("actualBeneficiaries", data.actualBeneficiaries);
      if (data.volunteerNote) formData.append("volunteerNote", data.volunteerNote);
      if (proofFile) formData.append("proof", proofFile);
      await claimService.markDelivered(deliverModal.id, formData);
      setDeliverModal({ open: false, id: null, claim: null });
      reset();
      setProofFile(null);
      setDeliveryOtpSent(false);
      fetchClaims();
    } catch (err) {
      setDeliverError(err.response?.data?.message || "Delivery update failed.");
    } finally {
      setDelivering(false);
    }
  };

  const currentTabLabel = statusFilter === "in_progress" ? "In Progress" :
    statusFilter === "delivered" ? "Delivered" :
    statusFilter === "expired" ? "Expired" :
    statusFilter === "rejected" ? "Rejected" : "Deliveries";

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            My Deliveries
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Manage ongoing food pickup and drop-off tasks assigned to you.
          </p>
        </div>
        <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {totalFiltered} {currentTabLabel}
        </span>
      </div>

      {/* Tabs & Search Bar Row */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#EEEAE3] dark:border-dark-border pb-3">
        <div className="flex items-center gap-2 overflow-x-auto flex-nowrap max-w-full [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "", label: "All Deliveries" },
            { key: "in_progress", label: "In Progress" },
            { key: "delivered", label: "Delivered" },
            { key: "expired", label: "Expired" },
            { key: "rejected", label: "Rejected" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => { setStatusFilter(tab.key); setPage(1); }}
              className={clsx(
                "px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap transition-all cursor-pointer border",
                statusFilter === tab.key
                  ? "bg-[#E5ECE7] text-[#1E4631] border-[#C2D4C8] shadow-xs"
                  : "bg-transparent text-[#756F67] border-transparent hover:bg-[#FAF7F2] hover:text-[#1F2420]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Bar Input */}
        <div className="relative w-full sm:w-72">
          <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search deliveries by title..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-7 py-1.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text placeholder-[#756F67] focus:outline-none focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] transition-all shadow-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#756F67] hover:text-[#1F2420] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {loading ? <PageLoader /> : !filteredClaims.length ? (
        <EmptyState
          icon="🚗"
          title="No deliveries found"
          description={
            searchQuery
              ? `No deliveries found matching search "${searchQuery}".`
              : "There are no food deliveries matching the selected status."
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedClaims.map((c) => (
              <div
                key={c._id}
                className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 transition-all duration-200 p-5 flex flex-col justify-between gap-4 group min-h-[220px]"
              >
                <div className="space-y-3">
                  {/* Top Header: Title & Status Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-serif text-base font-semibold text-[#1F2420] dark:text-dark-text line-clamp-1">
                        {c.listingId?.title || "Food Delivery"}
                      </h3>
                      {c.listingId?.quantity && (
                        <p className="text-xs font-semibold text-[#756F67] dark:text-dark-muted mt-0.5">
                          {c.listingId.quantity} {c.listingId.quantityUnit || "portions"}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusBadge status={c.status} />
                    </div>
                  </div>

                  {/* Locations & Meta Info */}
                  <div className="space-y-2 text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface/60 p-3 rounded-xl border border-[#EEEAE3] dark:border-dark-border/60">
                    {/* Pickup location */}
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] flex items-center justify-center flex-shrink-0 border border-[#C2D4C8]">
                        <MapPinIcon className="w-3.5 h-3.5 text-[#1E4631]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text">Pickup: </span>
                        <span className="truncate">
                          {c.listingId?.donorId?.organizationName || c.listingId?.donorId?.name || "Donor"}
                          {c.listingId?.pickupAddress?.city ? ` (${c.listingId.pickupAddress.city})` : ""}
                        </span>
                      </div>
                    </div>

                    {/* NGO Dropoff location */}
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] flex items-center justify-center flex-shrink-0 border border-[#C2D4C8]">
                        <MapPinIcon className="w-3.5 h-3.5 text-[#1E4631]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text">Drop: </span>
                        <span className="truncate">
                          {c.ngoId?.organizationName || c.ngoId?.name || "Recipient"}
                        </span>
                      </div>
                    </div>

                    {/* Timestamp inside card details box */}
                    {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(c.status) ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A64D45] pt-1 border-t border-[#EEEAE3] dark:border-dark-border/60">
                        <ClockIcon className="w-3.5 h-3.5 text-[#A64D45] flex-shrink-0" />
                        <span>Rejected at: {format(new Date(c.rejectedAt || c.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                      </div>
                    ) : c.status === "cancelled" ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#756F67] pt-1 border-t border-[#EEEAE3] dark:border-dark-border/60">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span>Cancelled at: {format(new Date(c.cancelledAt || c.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                      </div>
                    ) : c.status === "delivered" ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#667052] pt-1 border-t border-[#EEEAE3] dark:border-dark-border/60">
                        <ClockIcon className="w-3.5 h-3.5 text-[#667052] flex-shrink-0" />
                        <span>Delivered at: {format(new Date(c.deliveredAt || c.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                      </div>
                    ) : c.status === "expired" || (c.listingId?.expiresAt && new Date(c.listingId.expiresAt) <= new Date()) ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A64D45] pt-1 border-t border-[#EEEAE3] dark:border-dark-border/60">
                        <ClockIcon className="w-3.5 h-3.5 text-[#A64D45] flex-shrink-0" />
                        <span>Expired at: {format(new Date(c.listingId?.expiresAt || c.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Footer Action Buttons */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                  {c.status === "picked_up" && (
                    <button
                      type="button"
                      onClick={() => { setDeliverModal({ open: true, id: c._id, claim: c }); reset(); }}
                      className="px-3 py-1.5 rounded-[10px] bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                    >
                      Mark Delivered
                    </button>
                  )}
                  <Link to={`/volunteer/tasks/${c._id}`} className="ml-auto">
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D8] text-[#1F2420] hover:bg-[#E5ECE7] hover:text-[#1E4631] hover:border-[#C2D4C8] text-xs font-semibold transition-all shadow-xs cursor-pointer"
                    >
                      Details
                    </button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} hasNext={page < totalPages} hasPrev={page > 1} />
          )}
        </>
      )}

      {/* 5-Digit Pickup Verification Modal */}
      <Modal
        isOpen={pickupModal.open}
        onClose={() => { setPickupModal({ open: false, claim: null }); setPickupError(""); }}
        title="🔑 Confirm Hotel Pickup"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setPickupModal({ open: false, claim: null }); setPickupError(""); }}>Cancel</Button>
            <Button form="pickup-form" type="submit" loading={delivering}>Verify & Confirm Pickup</Button>
          </>
        }
      >
        <form id="pickup-form" onSubmit={handlePickupSubmit} className="space-y-4">
          {pickupError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {pickupError}
            </div>
          )}
          <p className="text-xs text-gray-600 dark:text-dark-muted">
            Please ask the Hotel / Restaurant donor for their <strong>5-digit Pickup OTP</strong> to verify food handover.
          </p>
          <Input
            label="5-Digit Pickup OTP"
            type="text"
            maxLength={5}
            placeholder="e.g. 29415"
            value={pickupOtpInput}
            onChange={(e) => setPickupOtpInput(e.target.value)}
            required
            autoFocus
          />
        </form>
      </Modal>

      {/* 5-Digit Delivery Verification Modal */}
      <Modal
        isOpen={deliverModal.open}
        onClose={() => { setDeliverModal({ open: false, id: null, claim: null }); setDeliveryOtpSent(false); setDeliverError(""); }}
        title="Confirm Delivery"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setDeliverModal({ open: false, id: null, claim: null }); setDeliveryOtpSent(false); setDeliverError(""); }}>Cancel</Button>
            <Button form="deliver-form" type="submit" loading={delivering} disabled={!deliveryOtpSent}>Verify & Confirm Delivery</Button>
          </>
        }
      >
        {(() => {
          const maxBen = (typeof deliverModal.claim?.ngoId === "object" ? deliverModal.claim?.ngoId?.beneficiaryCapacity : null) || DEFAULT_NGO_CAPACITY;
          return (
            <form id="deliver-form" onSubmit={handleSubmit(handleDeliver)} className="space-y-4">
              {deliverError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
                  {deliverError}
                </div>
              )}
              {/* Step 1: Send OTP to recipient */}
              <button
                type="button"
                disabled={delivering || deliveryOtpSending || deliveryOtpCooldown > 0}
                onClick={async () => {
                  if (deliveryOtpSendingRef.current || deliveryOtpCooldown > 0) return;
                  deliveryOtpSendingRef.current = true;
                  setDeliveryOtpSending(true);
                  setDeliverError("");
                  try {
                    await claimService.resendOtp(deliverModal.id, "delivery");
                    setDeliveryOtpSent(true);
                    startDeliveryOtpCooldown();
                    // Refresh to get updated claim with deliveryOtp stored
                    const res = await claimService.getById(deliverModal.id);
                    if (res.data?.data) {
                      setDeliverModal((prev) => ({ ...prev, claim: res.data.data }));
                    }
                  } catch (err) {
                    setDeliverError(err.response?.data?.message || "Failed to send OTP.");
                  } finally {
                    setDeliveryOtpSending(false);
                    deliveryOtpSendingRef.current = false;
                  }
                }}
                className={clsx(
                  "w-full py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50",
                  deliveryOtpSent
                    ? "bg-[#F0F5EE] text-[#4A7C59] border-[#B8D4BF] hover:bg-[#E6EFE4]"
                    : "bg-white dark:bg-dark-card text-[#1E4631] border-[#C2D4C8] hover:bg-[#E5ECE7]"
                )}
              >
                {deliveryOtpSending
                  ? "Sending OTP…"
                  : deliveryOtpCooldown > 0
                  ? `Resend (${deliveryOtpCooldown}s)`
                  : deliveryOtpSent
                  ? "Resend"
                  : "Send OTP"}
              </button>

              {/* Step 2: OTP + beneficiaries — only after sending */}
              {deliveryOtpSent && (
                <>
                  <Input
                    label="5-Digit Delivery OTP"
                    type="text"
                    maxLength={5}
                    placeholder="Enter OTP the recipient reads to you"
                    hint="Ask the recipient to check their email and read you the OTP"
                    required
                    {...register("deliveryOtp", { required: true })}
                  />
                  <Input
                    label={`Estimated Beneficiaries Served (Max ${maxBen}) *`}
                    type="number"
                    min={1}
                    max={maxBen}
                    placeholder="e.g. 35"
                    hint={`Number of beneficiaries served (Must be ${maxBen} or below)`}
                    required
                    {...register("actualBeneficiaries", {
                      required: "Estimated beneficiaries is required",
                      min: { value: 1, message: "Minimum 1 beneficiary required" },
                      max: { value: maxBen, message: `Maximum limit is ${maxBen} beneficiaries` },
                    })}
                  />
                  <PhotoUploadInput
                    label="Proof Photo (optional)"
                    onFileSelect={(file) => setProofFile(file || null)}
                    hint="Drag & drop, browse files, or take photo with camera"
                  />
                </>
              )}
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
