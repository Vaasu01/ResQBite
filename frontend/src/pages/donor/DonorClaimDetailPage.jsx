import { useEffect, useState, useCallback } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { useParams, Link } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge, Badge } from "@components/ui/Badge.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { Modal, ConfirmModal } from "@components/ui/Modal.jsx";
import { TaskRouteMap } from "@components/map/TaskRouteMap.jsx";
import { useDeliveryTracking } from "@hooks/useDeliveryTracking.js";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { ListingImageGallery } from "@components/listings/ListingImageGallery.jsx";
import {
  ArrowLeftIcon,
  BuildingOffice2Icon,
  PhoneIcon,
  EnvelopeIcon,
  MapPinIcon,
  ClockIcon,
  TruckIcon,
  CheckCircleIcon,
  XCircleIcon,
  UserIcon,
  SparklesIcon,
  DocumentCheckIcon,
  KeyIcon,
  ExclamationTriangleIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";
import { reportService } from "@services/reportService.js";
import { RejectionDetailsModal } from "@components/common/RejectionDetailsModal.jsx";

const get5DigitOtp = (str = "") => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return String(10000 + (Math.abs(hash) % 90000));
};

export default function DonorClaimDetailPage() {
  const { id } = useParams();
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [foodPhotosModal, setFoodPhotosModal] = useState(false);
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [actionModal, setActionModal] = useState({ open: false, type: "" });
  const [donorNote, setDonorNote] = useState("");
  const [actioning, setActioning] = useState(false);

  // Two-step Report modals
  const [reportNoticeModal, setReportNoticeModal] = useState(false);
  const [reportFormModal, setReportFormModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportError, setReportError] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [hasReported, setHasReported] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportReason || !reportReason.trim()) {
      setReportError("Please enter a reason for your report.");
      return;
    }
    setSubmittingReport(true);
    setReportError("");
    try {
      await reportService.createReport({
        claimId: claim._id,
        reason: reportReason.trim(),
      });
      setReportFormModal(false);
      setReportReason("");
      setHasReported(true);
      fetchClaim(true);
    } catch (err) {
      setReportError(err.response?.data?.message || "Failed to submit report.");
    } finally {
      setSubmittingReport(false);
    }
  };

  const fetchClaim = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await claimService.getById(id);
      setClaim(res.data.data);
    } catch {
      // Handled by component not-found view
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchClaim();
  }, [fetchClaim]);

  // Light poll every 5 seconds so the volunteer rating badge updates instantly
  // when the NGO submits a rating on their page (works on delivered claims too).
  useEffect(() => {
    const interval = setInterval(() => fetchClaim(true), 5000);
    return () => clearInterval(interval);
  }, [fetchClaim]);

  const runAction = async () => {
    setActioning(true);
    setActionError("");
    try {
      if (actionModal.type === "confirm") {
        await claimService.confirm(id, donorNote);
      } else {
        await claimService.reject(id, donorNote);
      }
      setActionModal({ open: false, type: "" });
      fetchClaim();
    } catch (err) {
      setActionError(err.response?.data?.message || "Action failed.");
      setActionModal({ open: false, type: "" });
    } finally {
      setActioning(false);
    }
  };

  const { coords } = useGeolocation();
  const { liveLocation } = useDeliveryTracking(claim, (updated) => setClaim(updated));

  if (loading) return <PageLoader />;

  if (!claim) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-gray-900 dark:text-dark-text">Claim not found</h2>
        <Link to="/donor/claims" className="mt-4 inline-block">
          <Button variant="secondary" leftIcon={<ArrowLeftIcon className="w-4 h-4" />}>
            Back to Claims
          </Button>
        </Link>
      </div>
    );
  }

  const listing = claim.listingId || {};
  const foodPrice = (typeof listing?.price === "number" && listing.price > 0)
    ? listing.price
    : (claim?.paymentDetails?.totalAmount || 0);
  const foodQty = Number(listing?.quantity) || 0;
  const foodUnitPrice = foodQty > 0 ? Math.round(foodPrice / foodQty) : foodPrice;
  const foodUnitLabel = listing?.quantityUnit
    ? listing.quantityUnit.replace(/portions/i, "portion").replace(/pieces/i, "piece").replace(/boxes/i, "box").replace(/bags/i, "bag").replace(/litres/i, "litre")
    : "unit";
  const ngo = (typeof claim.ngoId === "object" && claim.ngoId !== null) ? claim.ngoId : {};
  const volunteer = (typeof claim.volunteerId === "object" && claim.volunteerId !== null) ? claim.volunteerId : {};
  const donor = (typeof listing?.donorId === "object" && listing?.donorId) ? listing.donorId : (claim.donorId || {});
  const donorEmail = donor?.email || "";

  // Address formatting helper
  const formatAddr = (addr) => {
    if (!addr) return "";
    if (typeof addr === "string") return addr;
    const parts = [addr.street, addr.landmark, addr.city, addr.state, addr.zipCode || addr.pincode].filter(Boolean);
    return parts.join(", ");
  };

  // Pickup Map Data (Priority: 1. Donor Listing Location, 2. Live Device GPS, 3. Default)
  const getPickupLocation = () => {
    const lCoords = listing.location?.coordinates;
    if (lCoords && Array.isArray(lCoords) && lCoords.length === 2 && (lCoords[0] !== 0 || lCoords[1] !== 0)) {
      return { lat: lCoords[1], lng: lCoords[0] };
    }
    const dCoords = donor?.location?.coordinates;
    if (dCoords && Array.isArray(dCoords) && dCoords.length === 2 && (dCoords[0] !== 0 || dCoords[1] !== 0)) {
      return { lat: dCoords[1], lng: dCoords[0] };
    }
    return DEFAULT_MAP_CENTER;
  };

  const pickupLoc = getPickupLocation();
  const pickupData = {
    lat: pickupLoc.lat,
    lng: pickupLoc.lng,
    name: listing.donorId?.organizationName || listing.donorId?.name || "Donor Pickup",
    address: formatAddr(listing.pickupAddress) || formatAddr(donor.address) || "Donor Pickup Location",
    phone: listing.donorId?.phone,
  };

  // Robust helper to extract NGO coordinates
  const getNgoLocation = (ngoObj, listingObj) => {
    const c1 = ngoObj?.location?.coordinates;
    if (c1 && Array.isArray(c1) && c1.length === 2 && (c1[0] !== 0 || c1[1] !== 0)) {
      return { lat: c1[1], lng: c1[0] };
    }
    const c2 = listingObj?.ngoId?.location?.coordinates;
    if (c2 && Array.isArray(c2) && c2.length === 2 && (c2[0] !== 0 || c2[1] !== 0)) {
      return { lat: c2[1], lng: c2[0] };
    }
    const pCoords = listingObj?.location?.coordinates;
    if (pCoords && Array.isArray(pCoords) && pCoords.length === 2) {
      return { lat: pCoords[1], lng: pCoords[0] };
    }
    return { lat: 12.3050, lng: 76.6550 };
  };

  const ngoLoc = getNgoLocation(ngo, listing);

  const ngoData = {
    lat: ngoLoc.lat,
    lng: ngoLoc.lng,
    name: ngo.organizationName || ngo.name || "Recipient Shelter",
    address: formatAddr(ngo.address) || `${listing?.pickupAddress?.city || "Mysuru"} Distribution Site`,
    phone: ngo.phone,
  };

  const isDelivered = claim.status === "delivered";
  const isPickedUp = ["picked_up"].includes(claim.status);
  const claimIsAssigned = Boolean(claim?.volunteerId) && ["assigned", "picked_up", "delivered", "ngo_rejected"].includes(claim?.status);

  // Volunteer marker uses ONLY task/trip-specific sources:
  // 1. liveLocation, 2. currentVolunteerLocation, 3. initialVolunteerLocation
  // Do NOT fall back to general profile location (volunteer.location.coordinates)
  const rawVLat = liveLocation?.lat || claim?.currentVolunteerLocation?.lat || claim?.initialVolunteerLocation?.lat || null;
  const rawVLng = liveLocation?.lng || claim?.currentVolunteerLocation?.lng || claim?.initialVolunteerLocation?.lng || null;
  const hasRealVolunteerPos = rawVLat != null && !isNaN(rawVLat) && rawVLat !== 0
    && rawVLng != null && !isNaN(rawVLng) && rawVLng !== 0;

  const TERMINAL_STATUSES = ["delivered", "rejected", "rejected_at_pickup", "ngo_rejected", "cancelled", "expired"];
  const isTerminalStatus = TERMINAL_STATUSES.includes(claim.status);

  // Only show volunteer marker when assigned, has real GPS, and delivery is active.
  // Terminal states (delivered/rejected/cancelled/expired) → hide yellow dot.
  const volunteerData = claimIsAssigned && hasRealVolunteerPos && !isTerminalStatus ? {
    lat: rawVLat,
    lng: rawVLng,
    initialLat: claim?.initialVolunteerLocation?.lat ?? rawVLat,
    initialLng: claim?.initialVolunteerLocation?.lng ?? rawVLng,
    name: volunteer?.name || "Delivery Agent",
    phone: volunteer?.phone,
    status: claim.status,
  } : null;

  const getStepTime = (timeVal) => {
    if (!timeVal) return null;
    try {
      const d = new Date(timeVal);
      if (isNaN(d.getTime())) return null;
      return format(d, "dd MMM, hh:mm a");
    } catch {
      return null;
    }
  };

  // Dynamic step builder: Claimed -> Assigned -> Picked Up -> Delivered / Terminal stops
  const buildSteps = () => {
    const status = claim.status;
    const volunteer = claim.volunteerId;

    const claimedTime = getStepTime(claim.claimedAt || claim.createdAt);
    const assignedTime = getStepTime(claim.assignedAt || (volunteer ? (claim.createdAt || claim.updatedAt) : null));
    const pickedUpTime = getStepTime(claim.pickedUpAt || claim.pickupInspectionVerifiedAt || (["picked_up", "delivered", "ngo_rejected"].includes(status) ? claim.updatedAt : null));
    const deliveredTime = getStepTime(claim.deliveredAt || (status === "delivered" ? claim.updatedAt : null));
    const rejectedTime = getStepTime(claim.rejectedAt || claim.pickupRejectionVerifiedAt || claim.ngoRejectionVerifiedAt || claim.updatedAt);
    const expiredTime = getStepTime(listing.expiresAt || claim.updatedAt);
    const cancelledTime = getStepTime(claim.cancelledAt || claim.updatedAt);

    // 1. Always starts with Claimed
    const list = [
      {
        key: "claimed",
        label: "Claimed",
        done: true,
        time: claimedTime,
      }
    ];

    // Terminal immediately after Claimed (no volunteer assigned)
    if (!volunteer && status === "cancelled") {
      list.push({ key: "cancelled", label: "Cancelled", done: true, isCancelled: true, time: cancelledTime });
      return list;
    }
    if (!volunteer && (status === "expired" || (listing.expiresAt && new Date(listing.expiresAt) <= new Date() && status !== "delivered"))) {
      list.push({ key: "expired", label: "Expired", done: true, isExpired: true, time: expiredTime });
      return list;
    }
    if (!volunteer && ["rejected", "rejected_at_pickup"].includes(status)) {
      list.push({ key: "rejected", label: "Rejected (Claim)", done: true, isRejected: true, time: rejectedTime });
      return list;
    }

    // 2. Assigned Step
    const isAssignedDone = ["assigned", "picked_up", "delivered", "ngo_rejected"].includes(status) || !!volunteer;
    list.push({
      key: "assigned",
      label: "Assigned",
      done: isAssignedDone,
      time: isAssignedDone ? assignedTime : null,
    });

    const isFoodPickedUp = ["picked_up", "delivered", "ngo_rejected"].includes(status) || !!claim?.pickedUpAt;

    // Terminal after Assigned (if rejected BEFORE pickup)
    if (["rejected_at_pickup"].includes(status) || (status === "rejected" && !isFoodPickedUp)) {
      list.push({ key: "rejected_pickup", label: "Rejected (Pickup)", done: true, isRejected: true, time: rejectedTime });
      return list;
    }
    if (status === "cancelled" && !isFoodPickedUp) {
      list.push({ key: "cancelled", label: "Cancelled", done: true, isCancelled: true, time: cancelledTime });
      return list;
    }
    if (status === "expired" && !isFoodPickedUp) {
      list.push({ key: "expired", label: "Expired", done: true, isExpired: true, time: expiredTime });
      return list;
    }

    // 3. Picked Up Step
    list.push({
      key: "picked_up",
      label: "Picked Up",
      done: isFoodPickedUp,
      time: isFoodPickedUp ? pickedUpTime : null,
    });

    // Terminal after Picked Up (if rejected AT delivery / NGO rejected)
    if (status === "ngo_rejected" || (status === "rejected" && isFoodPickedUp)) {
      list.push({ key: "rejected_delivery", label: "Rejected (Delivery)", done: true, isRejected: true, time: rejectedTime });
      return list;
    }
    if (status === "cancelled" && isFoodPickedUp) {
      list.push({ key: "cancelled", label: "Cancelled", done: true, isCancelled: true, time: cancelledTime });
      return list;
    }
    if (status === "expired" && isFoodPickedUp) {
      list.push({ key: "expired", label: "Expired", done: true, isExpired: true, time: expiredTime });
      return list;
    }

    // 4. Delivered Step
    const isDeliveredDone = status === "delivered";
    list.push({
      key: "delivered",
      label: "Delivered",
      done: isDeliveredDone,
      time: isDeliveredDone ? deliveredTime : null,
    });

    return list;
  };

  const steps = buildSteps();

  const pickupOtp = claim.pickupOtp || get5DigitOtp((claim._id || "123") + "_pickup");
  const rejectionOtp = claim.rejectionOtp || claim.pickupRejectionOtp || get5DigitOtp((claim._id || "123") + "_reject");

  return (
    <div className="space-y-6 animate-fade-up">
      {actionError && (
        <Alert
          type="error"
          message={actionError}
          onDismiss={() => setActionError("")}
          className="mb-2"
        />
      )}
      {/* Top Header Row: Back Button + Title & Status Badge + Action Buttons */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5 flex-wrap">
          <Link
            to="/donor/claims"
            className="p-2 rounded-xl text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs inline-flex items-center justify-center"
            title="Back to All Claims"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </Link>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {listing.title || "Food Claim Details"}
            </h1>
            <StatusBadge status={claim.status} />
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Photos Button */}
          {listing?.images?.length > 0 && (
            <button
              type="button"
              onClick={() => setFoodPhotosModal(true)}
              className="inline-flex items-center justify-center bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] font-semibold px-4 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Photos</span>
            </button>
          )}

          {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(claim.status) && (
            <button
              type="button"
              onClick={() => setRejectionModalOpen(true)}
              className="inline-flex items-center justify-center bg-[#A64D45] hover:bg-[#1E4631] text-white font-semibold px-4 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Rejection Details</span>
            </button>
          )}

          {claim.status === "delivered" && (
            <Button
              variant="danger"
              size="sm"
              disabled={hasReported || Boolean(claim?.hasReported)}
              onClick={() => !(hasReported || Boolean(claim?.hasReported)) && setReportNoticeModal(true)}
              className="bg-[#A64D45] hover:bg-[#1E4631] disabled:hover:bg-[#A64D45] text-white font-semibold shadow-xs"
            >
              {hasReported || Boolean(claim?.hasReported) ? "Reported" : "Report"}
            </Button>
          )}
          {claim.status === "cancelled" && (
            <Button
              variant="danger"
              size="sm"
              disabled={hasReported || Boolean(claim?.hasReported)}
              onClick={() => !(hasReported || Boolean(claim?.hasReported)) && setReportNoticeModal(true)}
              className="bg-[#A64D45] hover:bg-[#1E4631] disabled:hover:bg-[#A64D45] text-white font-semibold shadow-xs"
            >
              {hasReported || Boolean(claim?.hasReported) ? "Reported" : "Report"}
            </Button>
          )}
        </div>
      </div>

      {/* Dynamic 4-Step Progress Card with Timestamps */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 sm:p-6 overflow-hidden">
        <div className="overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-1">
          <div className="min-w-[480px] sm:min-w-full w-full flex items-start justify-between px-1 sm:px-4">
            {steps.map((step, i) => {
              const isLast = i === steps.length - 1;
              const nextDone = steps[i + 1]?.done;

              return (
                <div key={step.key} className={clsx("flex items-start", !isLast && "flex-1")}>
                  <div className="flex flex-col items-center relative z-10 flex-shrink-0 min-w-[65px] sm:min-w-[80px]">
                    <div className={clsx(
                      "w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-all shadow-xs",
                      step.isRejected
                        ? "bg-[#A64D45] text-white"
                        : step.isCancelled || step.isExpired
                        ? "bg-[#756F67] text-white"
                        : step.done
                        ? "bg-[#667052] text-white"
                        : claim.status === step.key
                        ? "bg-[#173D29] text-white"
                        : "bg-white dark:bg-dark-surface border-2 border-[#E8E2D8] dark:border-dark-border text-[#756F67]"
                    )}>
                      {step.isRejected ? "✕" : step.isCancelled || step.isExpired ? "✕" : step.done ? "✓" : i + 1}
                    </div>
                    <span className={clsx(
                      "text-xs mt-1.5 font-semibold tracking-tight whitespace-nowrap text-center",
                      step.isRejected
                        ? "text-[#A64D45]"
                        : step.isCancelled || step.isExpired
                        ? "text-[#756F67]"
                        : step.done
                        ? "text-[#667052]"
                        : claim.status === step.key
                        ? "text-[#1E4631]"
                        : "text-[#756F67]"
                    )}>
                      {step.label}
                    </span>
                    {step.time ? (
                      <span className="text-[11px] mt-0.5 text-[#756F67] dark:text-dark-muted font-mono font-medium whitespace-nowrap text-center">
                        {step.time}
                      </span>
                    ) : (
                      <span className="text-[11px] mt-0.5 text-transparent select-none font-mono">
                        -
                      </span>
                    )}
                  </div>

                  {!isLast && (
                    <div className="flex-1 h-0.5 mx-2 relative top-[18px]">
                      <div className={clsx(
                        "w-full h-full transition-colors",
                        nextDone || step.done ? (steps[i + 1]?.isRejected ? "bg-[#A64D45]" : steps[i + 1]?.isCancelled || steps[i + 1]?.isExpired ? "bg-[#756F67]" : "bg-[#667052]") : "bg-[#E8E2D8] dark:bg-dark-border"
                      )} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Map Section */}
      <Card padding={false} className="overflow-hidden border border-gray-200 dark:border-dark-border shadow-card">
        <div className="p-4 border-b border-gray-100 dark:border-dark-border flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <MapPinIcon className="w-5 h-5 text-[#173D29]" />
            <h2 className="font-serif text-lg font-bold text-[#1F2420] dark:text-dark-text">
              Delivery Route & Locations
            </h2>
          </div>
          {/* OTPs are emailed directly — not shown here */}
        </div>
        <div className="p-3">
          <TaskRouteMap
            pickup={pickupData}
            delivery={ngoData}
            volunteer={volunteerData}
            height="450px"
            routeFrozen={true}
          />
        </div>
      </Card>

      {/* Details Grid: Food Details | Recipient (NGO) | Volunteer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Food Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center gap-2">
              <DocumentCheckIcon className="w-5 h-5 text-[#173D29]" />
              Food Details
            </h2>

            <div className="space-y-3 text-xs text-[#756F67] dark:text-dark-muted">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted block mb-0.5">
                  {listing?.category?.replace(/_/g, " ") || "Food Category"}
                </span>
                <h4 className="font-serif text-xl font-semibold text-[#1F2420] dark:text-dark-text leading-snug">
                  {listing?.title || "Food Item"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs">
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-medium text-[#756F67] dark:text-dark-muted flex-shrink-0">Food Price:</span>
                  <strong className="text-[#1F2420] dark:text-dark-text font-semibold text-right">
                    {foodPrice > 0 ? (
                      foodQty > 1 ? (
                        <span>
                          ₹{foodPrice}{" "}
                          <span className="text-[#756F67] dark:text-dark-muted font-normal text-[11px]">
                            (₹{foodUnitPrice} / {foodUnitLabel})
                          </span>
                        </span>
                      ) : (
                        `₹${foodPrice}`
                      )
                    ) : (
                      "Free"
                    )}
                  </strong>
                </div>

                <div className="flex justify-between items-baseline gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                  <span className="font-medium text-[#756F67] dark:text-dark-muted flex-shrink-0">Quantity:</span>
                  <strong className="text-[#1F2420] dark:text-dark-text font-semibold text-right">
                    {listing?.quantity} {listing?.quantityUnit || "portions"}
                  </strong>
                </div>

                {listing?.servingTemperature && (
                  <div className="flex justify-between items-baseline gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                    <span className="font-medium text-[#756F67] dark:text-dark-muted flex-shrink-0">Serving Temp:</span>
                    <strong className="text-[#1F2420] dark:text-dark-text font-semibold capitalize text-right">
                      {listing.servingTemperature.replace(/_/g, " ")}
                    </strong>
                  </div>
                )}

                {listing?.expiresAt && (
                  <div className="flex justify-between items-baseline gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                    <span className="font-medium text-[#756F67] dark:text-dark-muted flex-shrink-0">Expiry Time:</span>
                    <strong className="text-[#1F2420] dark:text-dark-text font-semibold text-right">
                      {format(new Date(listing.expiresAt), "dd MMM yyyy, hh:mm a")}
                    </strong>
                  </div>
                )}
              </div>

              {listing?.description && (
                <div className="space-y-1">
                  <span className="font-semibold text-[#756F67] dark:text-dark-text block">Description:</span>
                  <p className="text-[#1F2420] dark:text-dark-muted leading-relaxed bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs">
                    {listing.description}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Recipient Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center gap-2">
              <BuildingOffice2Icon className="w-5 h-5 text-[#173D29]" />
              Recipient
            </h2>

            <div className="space-y-3 text-xs text-[#756F67] dark:text-dark-muted">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted block mb-0.5">
                  Claiming Organization / Shelter
                </span>
                <h4 className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug">
                  {ngo.organizationName || ngo.name || "Recipient Shelter"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                <div className="flex items-start gap-2">
                  <MapPinIcon className="w-4 h-4 text-[#173D29] flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#1F2420] dark:text-dark-text block font-semibold">Drop-off Address:</strong>
                    <p className="text-[#756F67] dark:text-dark-muted mt-0.5 leading-relaxed">
                      {formatAddr(ngo.address) || "Shelter Location Specified"}
                    </p>
                  </div>
                </div>

                {ngo.phone && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                    <PhoneIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                    <span className="font-semibold text-[#1F2420] dark:text-dark-text">Phone: </span>
                    <a href={`tel:${ngo.phone}`} className="text-[#756F67] dark:text-dark-text font-mono font-medium hover:text-[#1E4631]">
                      {ngo.phone}
                    </a>
                  </div>
                )}

              </div>

              {claim.ngoNote && (
                <div className="space-y-1">
                  <span className="font-semibold text-[#756F67] dark:text-dark-text block">NGO Claim Note:</span>
                  <p className="text-[#1F2420] dark:text-dark-muted leading-relaxed bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs">
                    {claim.ngoNote}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 3: Delivery Agent Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center gap-2">
              <TruckIcon className="w-5 h-5 text-[#173D29]" />
              Delivery Agent
            </h2>

            <div className="space-y-3 text-xs text-[#756F67] dark:text-dark-muted">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted block mb-0.5">
                  Assigned Delivery Driver
                </span>
                <h4 className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug">
                  {volunteer?.name || volunteer?.organizationName || "Delivery Agent"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                {/* Rating Badge — volunteer's overall average across ALL deliveries */}
                <div className="flex items-center gap-2 flex-wrap">
                  {(() => {
                    const count  = typeof volunteer?.totalRatingsCount === "number" ? volunteer.totalRatingsCount : 0;
                    const rawAvg = volunteer?.averageRating;
                    const avg    = count > 0 && typeof rawAvg === "number" && !isNaN(rawAvg) ? rawAvg : 0;
                    const rounded = Math.min(5, Math.max(0, Math.round(avg)));
                    return (
                      <div className="flex items-center gap-1.5 bg-white dark:bg-dark-card border border-[#EEEAE3] dark:border-dark-border px-2.5 py-1 rounded-lg text-xs font-bold text-[#1F2420] dark:text-dark-text shadow-2xs">
                        <span className="text-amber-400 text-sm">
                          {"★".repeat(rounded)}{"☆".repeat(5 - rounded)}
                        </span>
                        <span>{count > 0 ? avg.toFixed(1) : "—"}</span>
                        <span className="text-[10px] text-[#756F67] dark:text-dark-muted font-normal">
                          ({count} {count === 1 ? "rating" : "ratings"})
                        </span>
                      </div>
                    );
                  })()}

                  {claim?.volunteerRating?.rating && (
                    <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                      Rated {claim.volunteerRating.rating}/5
                    </span>
                  )}
                </div>

                {volunteer?.phone && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                    <PhoneIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                    <span className="font-semibold text-[#1F2420] dark:text-dark-text">Phone: </span>
                    <a href={`tel:${volunteer.phone}`} className="text-[#756F67] dark:text-dark-text font-mono font-medium hover:text-[#1E4631]">
                      {volunteer.phone}
                    </a>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm/Reject Modal */}
      <ConfirmModal
        isOpen={actionModal.open}
        onClose={() => setActionModal({ open: false, type: "" })}
        onConfirm={runAction}
        title={actionModal.type === "confirm" ? "Confirm Claim" : "Reject Claim"}
        message={
          actionModal.type === "confirm"
            ? "Confirm this claim? The NGO will be notified to arrange pickup."
            : "Reject this claim? The listing will become available again for other NGOs."
        }
        confirmLabel={actionModal.type === "confirm" ? "Confirm" : "Reject"}
        variant={actionModal.type === "confirm" ? "primary" : "danger"}
        loading={actioning}
      />

      {/* ── Donor Report Step 1: Guidelines Notice Modal ──────────────────── */}
      <Modal
        isOpen={reportNoticeModal}
        onClose={() => setReportNoticeModal(false)}
        title="Report Guidelines"
        size="sm"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setReportNoticeModal(false)}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:text-[#1E4631] transition-all shadow-xs cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setReportNoticeModal(false);
                setReportFormModal(true);
              }}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white transition-all shadow-xs cursor-pointer text-center"
            >
              Continue to Report
            </button>
          </div>
        }
      >
        <div className="space-y-3.5 text-xs text-[#756F67] dark:text-dark-muted">
          <p className="font-medium text-[#1F2420] dark:text-dark-text leading-relaxed">
            You are filing an official platform report regarding{" "}
            {claim.status === "delivered" ? (
              <>Driver <strong>{volunteer.name || "Volunteer"}</strong></>
            ) : (
              <>NGO <strong>{ngo.organizationName || ngo.name || "NGO Shelter"}</strong></>
            )}{" "}
            for this claim (<strong>{listing?.title || "Food Claim"}</strong>).
          </p>
          <div className="bg-[#E5ECE7] dark:bg-dark-surface p-3.5 rounded-xl border border-[#C2D4C8] dark:border-dark-border space-y-2 text-[#1E4631] dark:text-dark-text">
            <span className="font-bold block text-xs">Important Instructions:</span>
            <ul className="list-disc pl-4 space-y-1 text-[11px] font-medium leading-relaxed">
              <li>Reports are sent directly to RescueBite Platform Administration for investigation.</li>
              <li>Describe specific details regarding issues encountered with this {claim.status === "delivered" ? "driver" : "NGO shelter"}.</li>
              <li>This report will be kept confidential and will not be displayed on your donor dashboard.</li>
            </ul>
          </div>
        </div>
      </Modal>

      {/* ── Donor Report Step 2: Form Modal ───────────────────────────────── */}
      <Modal
        isOpen={reportFormModal}
        onClose={() => setReportFormModal(false)}
        title={`Report: ${
          claim.status === "delivered"
            ? volunteer.name || "Driver"
            : ngo.organizationName || ngo.name || "NGO Shelter"
        }`}
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setReportFormModal(false)}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:text-[#1E4631] transition-all shadow-xs cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              form="donor-report-form"
              type="submit"
              disabled={submittingReport}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white transition-all shadow-xs cursor-pointer disabled:opacity-50 text-center"
            >
              {submittingReport ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        }
      >
        <form id="donor-report-form" onSubmit={handleReportSubmit} className="space-y-4">
          {reportError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {reportError}
            </div>
          )}
          <div className="text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border">
            <span className="font-semibold text-[#1F2420] dark:text-dark-text block mb-0.5">Delivery Task:</span>
            <p className="font-medium text-[#1F2420] dark:text-dark-text">{listing?.title || "Food Claim"}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">
              Reason for Report *
            </label>
            <textarea
              rows={4}
              required
              placeholder={`Describe the reason for reporting this ${claim.status === "delivered" ? "delivery agent" : "recipient shelter"}...`}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all"
            />
          </div>
        </form>
      </Modal>

      {/* Dark Food Photos Popup Modal */}
      <Modal
        isOpen={foodPhotosModal}
        onClose={() => setFoodPhotosModal(false)}
        title={null}
        size="md"
        bodyClassName="p-0 bg-gray-950"
      >
        <ListingImageGallery
          images={listing?.images || []}
          title={listing?.title}
          onClose={() => setFoodPhotosModal(false)}
        />
      </Modal>

      <RejectionDetailsModal
        isOpen={rejectionModalOpen}
        onClose={() => setRejectionModalOpen(false)}
        claim={claim}
      />
    </div>
  );
}
