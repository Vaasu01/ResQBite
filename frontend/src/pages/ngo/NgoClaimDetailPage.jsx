import { useEffect, useState, useCallback, useRef } from "react";
import { DEFAULT_MAP_CENTER, STIPEND_BASE, STIPEND_PER_KM } from "@utils/constants.js";
import { useParams, Link, useNavigate } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { Modal, ConfirmModal } from "@components/ui/Modal.jsx";
import { TaskRouteMap } from "@components/map/TaskRouteMap.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { useDeliveryTracking } from "@hooks/useDeliveryTracking.js";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import {
  ArrowLeftIcon,
  BuildingOffice2Icon,
  PhoneIcon,
  EnvelopeIcon,
  ClockIcon,
  TruckIcon,
  DocumentCheckIcon,
  BanknotesIcon,
  KeyIcon,
  ExclamationTriangleIcon,
  PhotoIcon,
  MapPinIcon,
} from "@heroicons/react/24/outline";
import { ListingImageGallery } from "@components/listings/ListingImageGallery.jsx";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";
import { reportService } from "@services/reportService.js";
import { RejectionDetailsModal } from "@components/common/RejectionDetailsModal.jsx";

export default function NgoClaimDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [cancelModal, setCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [rejectionModalOpen,  setRejectionModalOpen]  = useState(false);
  const [foodPhotosModal,     setFoodPhotosModal]     = useState(false);
  const [calculatedTripKm,    setCalculatedTripKm]    = useState(null);

  // Delivery rejection state
  const [rejectDeliveryModal, setRejectDeliveryModal] = useState(false);
  const [rejectReason,        setRejectReason]        = useState("food_spoiled");
  const [rejectOtpInput,      setRejectOtpInput]      = useState("");
  const [rejecting,           setRejecting]           = useState(false);
  const [rejectionOtpSent,    setRejectionOtpSent]    = useState(false);
  const [rejectionOtpSending, setRejectionOtpSending] = useState(false);
  const [rejectionOtpCooldown, setRejectionOtpCooldown] = useState(0);
  const [rejectError,         setRejectError]         = useState("");
  const rejectionOtpSendingRef = useRef(false);
  const rejectionOtpCooldownRef = useRef(null);

  const startRejectionOtpCooldown = () => {
    setRejectionOtpCooldown(60);
    if (rejectionOtpCooldownRef.current) clearInterval(rejectionOtpCooldownRef.current);
    rejectionOtpCooldownRef.current = setInterval(() => {
      setRejectionOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(rejectionOtpCooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (rejectionOtpCooldownRef.current) clearInterval(rejectionOtpCooldownRef.current);
    };
  }, []);

  // Volunteer Rating Modal states
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);
  const [ratingHover, setRatingHover] = useState(0);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState("");

  // Two-step Volunteer Report modals
  const [reportNoticeModal, setReportNoticeModal] = useState(false);
  const [reportFormModal, setReportFormModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [hasReported, setHasReported] = useState(false);
  const [reportError, setReportError] = useState("");

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportReason || !reportReason.trim()) {
      setReportError("Please enter a reason for reporting the delivery agent.");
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

  const handleRatingSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRating || selectedRating < 1 || selectedRating > 5) {
      setRatingError("Please select a rating between 1 and 5 stars.");
      return;
    }
    setSubmittingRating(true);
    setRatingError("");
    try {
      const res = await claimService.rateVolunteer(id, {
        rating: selectedRating,
        feedback: "",
      });
      setRatingModalOpen(false);
      // Immediately refresh claim so updated averageRating + totalRatingsCount
      // from the volunteer's User document are reflected in the UI instantly.
      await fetchClaim();
    } catch (err) {
      setRatingError(err.response?.data?.message || "Failed to submit rating.");
    } finally {
      setSubmittingRating(false);
    }
  };

  const fetchClaim = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await claimService.getById(id);
      setClaim(res.data.data);
    } catch {
      if (!silent) {
        setPageError("Failed to load claim details.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchClaim();
    // Poll silently every 5s — useDeliveryTracking handles real-time GPS updates
    const interval = setInterval(() => {
      fetchClaim(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchClaim]);

  const handleCancel = async () => {
    setCancelling(true);
    setPageError("");
    try {
      await claimService.cancel(id, "Cancelled by NGO");
      setCancelModal(false);
      fetchClaim();
    } catch (err) {
      setPageError(err.response?.data?.message || "Cancel failed.");
    } finally {
      setCancelling(false);
    }
  };

  const { coords } = useGeolocation();
  const { liveLocation } = useDeliveryTracking(claim, (updated) => setClaim(updated));

  if (loading) return <PageLoader />;

  if (!claim) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-gray-900 dark:text-dark-text">Claim not found</h2>
        <Link to="/ngo/claims" className="mt-4 inline-block">
          <Button variant="secondary" leftIcon={<ArrowLeftIcon className="w-4 h-4" />}>
            Back to All Claims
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
  const donor = (typeof listing?.donorId === "object" && listing?.donorId) ? listing.donorId : (claim.donorId || {});
  const donorEmail = donor?.email || "";
  const ngo = (typeof claim.ngoId === "object" && claim.ngoId !== null) ? claim.ngoId : {};
  const volunteer = (typeof claim.volunteerId === "object" && claim.volunteerId !== null) ? claim.volunteerId : {};

  const formatAddr = (addr) => {
    if (!addr) return "";
    if (typeof addr === "string") return addr;
    const parts = [addr.street, addr.landmark, addr.city, addr.state, addr.zipCode || addr.pincode].filter(Boolean);
    return parts.join(", ");
  };

  const getPickupLocation = (listingObj, donorObj) => {
    const lCoords = listingObj?.location?.coordinates;
    if (lCoords && Array.isArray(lCoords) && lCoords.length === 2 && (lCoords[0] !== 0 || lCoords[1] !== 0)) {
      return { lat: lCoords[1], lng: lCoords[0] };
    }
    const dCoords = donorObj?.location?.coordinates;
    if (dCoords && Array.isArray(dCoords) && dCoords.length === 2 && (dCoords[0] !== 0 || dCoords[1] !== 0)) {
      return { lat: dCoords[1], lng: dCoords[0] };
    }
    return DEFAULT_MAP_CENTER;
  };

  const pickupLoc = getPickupLocation(listing, donor);
  const pickupData = {
    lat: pickupLoc.lat,
    lng: pickupLoc.lng,
    name: donor.organizationName || donor.businessName || donor.hotelName || donor.restaurantName || donor.bakeryName || donor.name || "Hotel / Restaurant Donor",
    address: formatAddr(listing.pickupAddress) || formatAddr(donor.address) || "Donor Pickup Location",
    phone: donor.phone,
  };

  // Robust helper to extract NGO coordinates (Priority: 1. NGO DB Location, 2. Live Device GPS, 3. Exact Pickup Location)
  const getNgoLocation = (ngoObj, listingObj) => {
    const c1 = ngoObj?.location?.coordinates;
    if (c1 && Array.isArray(c1) && c1.length === 2 && (c1[0] !== 0 || c1[1] !== 0)) {
      return { lat: c1[1], lng: c1[0] };
    }
    const c2 = listingObj?.ngoId?.location?.coordinates;
    if (c2 && Array.isArray(c2) && c2.length === 2 && (c2[0] !== 0 || c2[1] !== 0)) {
      return { lat: c2[1], lng: c2[0] };
    }
    if (coords?.lat != null && coords?.lng != null) {
      return { lat: coords.lat, lng: coords.lng };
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
    address: formatAddr(ngo.address) || `${listing?.pickupAddress?.city || "Recipient"} Distribution Point`,
    phone: ngo.phone,
  };

  const isDelivered = claim.status === "delivered";
  const isPickedUp = ["picked_up"].includes(claim.status);

  // claimIsAssigned must be declared BEFORE volunteerData which depends on it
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

  // Only render the volunteer marker when a volunteer is truly assigned,
  // has a real location, AND the delivery is still active (not terminal).
  // After delivered/rejected/cancelled/expired → hide the yellow dot.
  const volunteerData = claimIsAssigned && hasRealVolunteerPos && !isTerminalStatus ? {
    lat: rawVLat,
    lng: rawVLng,
    // Frozen acceptance-time position for route computation (never changes)
    initialLat: claim?.initialVolunteerLocation?.lat ?? rawVLat,
    initialLng: claim?.initialVolunteerLocation?.lng ?? rawVLng,
    name: volunteer?.name || "Delivery Agent",
    phone: volunteer?.phone,
    status: claim.status,
  } : null;

  const calculatedKmNum = typeof calculatedTripKm === "number"
    ? calculatedTripKm
    : (typeof calculatedTripKm === "object" && calculatedTripKm !== null)
    ? calculatedTripKm.totalTripKm
    : null;

  // Before any volunteer accepts, expense must show "NA" — not an estimated value.
  // Only read the frozen DB value (set atomically at acceptance time).
  const frozenStipend   = typeof claim?.stipendAmount === "number" && !isNaN(claim.stipendAmount) ? claim.stipendAmount : null;
  const frozenDistance  = typeof claim?.totalTripDistance === "number" && !isNaN(claim.totalTripDistance)
    ? claim.totalTripDistance
    : typeof claim?.distanceKm === "number" && !isNaN(claim.distanceKm)
    ? claim.distanceKm
    : null;

  // Display values: authoritative from DB if assigned, "NA" otherwise
  const stipendDisplay  = claimIsAssigned && frozenStipend  != null ? `₹${frozenStipend.toLocaleString()}` : "NA";
  const distanceDisplay = claimIsAssigned && frozenDistance != null ? `${frozenDistance.toFixed(1)} km` : "NA";

  // Keep a numeric total for any map calculations that need it (falls back safely)
  const totalTripKm = frozenDistance ?? (typeof calculatedKmNum === "number" && !isNaN(calculatedKmNum) ? calculatedKmNum : 5.0);
  const stipendAmount = frozenStipend ?? (STIPEND_BASE + Math.round(totalTripKm * STIPEND_PER_KM));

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

  const deliveryOtp    = claim?.deliveryOtp;
  const rejectionOtp   = claim?.deliveryRejectionOtp;

  // Handle delivery rejection — NGO provides the OTP it got from the agent's email
  const handleRejectDelivery = async (e) => {
    e.preventDefault();
    if (!rejectOtpInput || rejectOtpInput.trim().length !== 5) {
      setRejectError("Please enter the 5-digit Rejection OTP the delivery agent reads to you.");
      return;
    }
    setRejecting(true);
    setRejectError("");
    try {
      await claimService.ngoInspect(id, {
        decision: "rejected",
        reason: rejectReason,
        rejectionOtp: rejectOtpInput.trim(),
      });
      setRejectDeliveryModal(false);
      setRejectOtpInput("");
      setRejectionOtpSent(false);
      fetchClaim();
    } catch (err) {
      setRejectError(err.response?.data?.message || "Failed to submit rejection.");
    } finally {
      setRejecting(false);
    }
  };

  const handleSendRejectionOtp = async () => {
    if (rejectionOtpSendingRef.current || rejectionOtpCooldown > 0) return;
    rejectionOtpSendingRef.current = true;
    setRejectionOtpSending(true);
    setRejectError("");
    try {
      await claimService.resendOtp(id, "delivery_rejection");
      setRejectionOtpSent(true);
      startRejectionOtpCooldown();
      await fetchClaim(true);
    } catch (err) {
      setRejectError(err.response?.data?.message || "Failed to send OTP.");
    } finally {
      setRejectionOtpSending(false);
      rejectionOtpSendingRef.current = false;
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* Top Header Row: Back Button + Title & Status Badge + Action Buttons */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5 flex-wrap">
          <Link
            to="/ngo/claims"
            className="p-2 rounded-xl text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs inline-flex items-center justify-center"
            title="Back to All Claims"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </Link>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {listing.title || "Food Claim"}
            </h1>
            <StatusBadge status={claim.status} />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Food Photos Button */}
          {listing?.images?.length > 0 && (
            <button
              type="button"
              onClick={() => setFoodPhotosModal(true)}
              className="inline-flex items-center justify-center bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] font-semibold px-4 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Photos</span>
            </button>
          )}
          {["picked_up"].includes(claim.status) && (
            <button
              type="button"
              onClick={() => setRejectDeliveryModal(true)}
              className="inline-flex items-center justify-center bg-[#A64D45] hover:bg-[#1E4631] text-white font-semibold px-5 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Reject Delivery</span>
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

      {/* Interactive Delivery Route Map with Expense & Delivery OTP Integrated in Header */}
      <Card padding={false} className="overflow-hidden border border-[#E8E2D8] dark:border-dark-border shadow-xs rounded-2xl">
        <div className="p-4 sm:p-5 border-b border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <MapPinIcon className="w-5 h-5 text-[#173D29]" />
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">
              Delivery Route & Locations
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium flex-wrap">
            {/* Delivery Expense Badge */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text font-semibold px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
              <span>Expense: {stipendDisplay}</span>
            </div>
          </div>
        </div>

        <ErrorBoundary>
          <TaskRouteMap
            pickup={pickupData}
            delivery={ngoData}
            volunteer={volunteerData}
            height="380px"
            onRouteCalculated={(stats) => setCalculatedTripKm(stats?.totalTripKm || stats)}
            routeFrozen={Boolean(claim?.initialCalculationDone && claim?.totalTripDistance)}
          />
        </ErrorBoundary>
      </Card>

      {/* Details Grid: Food Details | Donor (Pickup) | Volunteer */}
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

        {/* Card 2: Donor (Pickup) Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center gap-2">
              <BuildingOffice2Icon className="w-5 h-5 text-[#173D29]" />
              Donor (Pickup)
            </h2>

            <div className="space-y-3 text-xs text-[#756F67] dark:text-dark-muted">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted block mb-0.5">
                  Food Donor Organization
                </span>
                <h4 className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug">
                  {donor.organizationName || donor.businessName || donor.name || "Donor Organization"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                <div className="flex items-start gap-2">
                  <MapPinIcon className="w-4 h-4 text-[#173D29] flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#1F2420] dark:text-dark-text block font-semibold">Pickup Address:</strong>
                    <p className="text-[#756F67] dark:text-dark-muted mt-0.5 leading-relaxed">
                      {formatAddr(listing?.pickupAddress) || formatAddr(donor?.address) || "Address Not Specified"}
                    </p>
                  </div>
                </div>

                {donor.phone && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EEEAE3] dark:border-dark-border">
                    <PhoneIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                    <span className="font-semibold text-[#1F2420] dark:text-dark-text">Phone: </span>
                    <a href={`tel:${donor.phone}`} className="text-[#756F67] dark:text-dark-text font-mono font-medium hover:text-[#1E4631]">
                      {donor.phone}
                    </a>
                  </div>
                )}

              {listing?.pickupInstructions && (
                <div className="space-y-1">
                  <span className="font-semibold text-[#756F67] dark:text-dark-text block">Pickup Instructions:</span>
                  <p className="text-[#1F2420] dark:text-dark-muted leading-relaxed bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs">
                    {listing.pickupInstructions}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

        {/* Card 3: Volunteer Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center gap-2">
              <TruckIcon className="w-5 h-5 text-[#173D29]" />
              Delivery Agent
            </h2>

            <div className="space-y-3 text-xs text-[#756F67] dark:text-dark-muted">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted block mb-0.5">
                  Assigned Delivery Agent
                </span>
                <h4 className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug">
                  {volunteer?.name || volunteer?.organizationName || "delivery agent"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                {/* Rating Badge — shows volunteer's overall average across ALL deliveries */}
                <div className="flex items-center gap-2 flex-wrap">
                  {(() => {
                    const count  = typeof volunteer?.totalRatingsCount === "number" ? volunteer.totalRatingsCount : 0;
                    const rawAvg = volunteer?.averageRating;
                    // Only show a real average when at least one rating exists
                    const avg    = count > 0 && typeof rawAvg === "number" && !isNaN(rawAvg)
                      ? rawAvg : 0;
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

                  {/* Rate Me Button (Disappears 24 hours after delivery) */}
                  {(() => {
                    if (claim.status !== "delivered") return null;
                    const deliveredAtTime = claim.deliveredAt || claim.updatedAt || claim.createdAt;
                    const hoursSinceDelivery = (Date.now() - new Date(deliveredAtTime).getTime()) / (1000 * 60 * 60);
                    const isWithin24Hours = hoursSinceDelivery <= 24;
                    const hasBeenRated = Boolean(claim.volunteerRating && claim.volunteerRating.rating);

                    if (!isWithin24Hours && !hasBeenRated) return null;

                    return hasBeenRated ? (
                      <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                        Rated {claim.volunteerRating.rating}/5
                      </span>
                    ) : (
                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => setRatingModalOpen(true)}
                        className="bg-amber-500 hover:bg-amber-600 text-white font-bold py-1 px-3 rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
                      >
                        <StarSolidIcon className="w-3.5 h-3.5 text-white" />
                        <span>Rate Me</span>
                      </Button>
                    );
                  })()}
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

      <ConfirmModal
        isOpen={cancelModal}
        onClose={() => setCancelModal(false)}
        onConfirm={handleCancel}
        title="Cancel Claim"
        message="Are you sure you want to cancel this claim? The listing will become available again."
        confirmLabel="Cancel Claim"
        variant="danger"
        loading={cancelling}
      />

      {/* Reject Delivery Modal */}
      <Modal
        isOpen={rejectDeliveryModal}
        onClose={() => { setRejectDeliveryModal(false); setRejectOtpInput(""); setRejectionOtpSent(false); }}
        title="Reject Delivery"
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
            <button type="button" onClick={() => { setRejectDeliveryModal(false); setRejectOtpInput(""); setRejectionOtpSent(false); }}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:text-[#1E4631] transition-all cursor-pointer text-center">
              Cancel
            </button>
            <button type="submit" form="reject-delivery-form" disabled={rejecting || !rejectionOtpSent}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-[#A64D45] hover:bg-[#1E4631] text-white transition-all cursor-pointer disabled:opacity-50 text-center">
              {rejecting ? "Processing…" : "Confirm Rejection"}
            </button>
          </div>
        }
      >
        <form id="reject-delivery-form" onSubmit={handleRejectDelivery} className="space-y-4 text-xs">
          {rejectError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {rejectError}
            </div>
          )}
          {/* Step 1: Send Rejection OTP to delivery agent */}
          <button
            type="button"
            disabled={rejecting || rejectionOtpSending || rejectionOtpCooldown > 0}
            onClick={handleSendRejectionOtp}
            className={clsx(
              "w-full py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50",
              rejectionOtpSent
                ? "bg-[#F0F5EE] text-[#4A7C59] border-[#B8D4BF] hover:bg-[#E6EFE4]"
                : "bg-white dark:bg-dark-card text-[#A64D45] border-[#C2D4C8] hover:bg-[#FAF4EE]"
            )}
          >
            {rejectionOtpSending
              ? "Sending OTP…"
              : rejectionOtpCooldown > 0
              ? `Resend (${rejectionOtpCooldown}s)`
              : rejectionOtpSent
              ? "Resend"
              : "Send OTP"}
          </button>

          <div>
            <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">Rejection Reason *</label>
            <select value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} required
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none">
              <option value="food_spoiled">Food spoiled or unsafe</option>
              <option value="damaged_during_transport">Food damaged during transport</option>
              <option value="arrived_after_expiry">Arrived after expiry</option>
              <option value="wrong_quantity">Wrong quantity delivered</option>
              <option value="packaging_damaged">Packaging damaged</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Step 2: Enter OTP the agent reads to you — only shown after sending */}
          {rejectionOtpSent && (
            <div>
              <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">5-Digit Rejection OTP * (agent reads this to you)</label>
              <input type="tel" inputMode="numeric" maxLength={5} required
                value={rejectOtpInput} onChange={(e) => setRejectOtpInput(e.target.value.replace(/\D/g, "").slice(0, 5))}
                placeholder="Enter 5-digit OTP"
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#A64D45]/20 focus:border-[#A64D45] focus:outline-none font-mono tracking-widest" />
            </div>
          )}
        </form>
      </Modal>

      <RejectionDetailsModal
        isOpen={rejectionModalOpen}
        onClose={() => setRejectionModalOpen(false)}
        claim={claim}
      />

      {/* ── Volunteer Report Step 1: Guidelines Notice Modal ──────────────── */}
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
            You are filing an official platform report regarding Delivery Agent <strong>{volunteer.name || "Delivery Agent"}</strong> for this claim (<strong>{listing?.title || "Food Claim"}</strong>).
          </p>
          <div className="bg-[#E5ECE7] dark:bg-dark-surface p-3.5 rounded-xl border border-[#C2D4C8] dark:border-dark-border space-y-2 text-[#1E4631] dark:text-dark-text">
            <span className="font-bold block text-xs">Important Instructions:</span>
            <ul className="list-disc pl-4 space-y-1 text-[11px] font-medium leading-relaxed">
              <li>Reports are sent directly to RescueBite Platform Administration for investigation.</li>
              <li>Describe specific details regarding issues encountered with this driver.</li>
              <li>This report will be kept confidential and will not be displayed on your dashboard.</li>
            </ul>
          </div>
        </div>
      </Modal>

      {/* ── Volunteer Report Step 2: Form Modal ───────────────────────────── */}
      <Modal
        isOpen={reportFormModal}
        onClose={() => setReportFormModal(false)}
        title={`Report: ${volunteer.name || "Driver"}`}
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
              form="report-volunteer-form"
              type="submit"
              disabled={submittingReport}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white transition-all shadow-xs cursor-pointer disabled:opacity-50 text-center"
            >
              {submittingReport ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        }
      >
        <form id="report-volunteer-form" onSubmit={handleReportSubmit} className="space-y-4">
          {reportError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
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
              placeholder="Describe the reason for reporting this driver..."
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all"
            />
          </div>
        </form>
      </Modal>

      {/* Pure Edge-to-Edge Dark Food Photos Popup Modal */}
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

      {/* ── Rate Volunteer Modal ────────────────────────────────────────── */}
      <Modal
        isOpen={ratingModalOpen}
        onClose={() => setRatingModalOpen(false)}
        title="⭐ Rate Delivery Agent"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRatingModalOpen(false)}>
              Cancel
            </Button>
            <Button
              form="rate-volunteer-form"
              type="submit"
              variant="primary"
              loading={submittingRating}
              className="bg-amber-500 hover:bg-amber-600 text-white font-bold"
            >
              Submit Rating
            </Button>
          </>
        }
      >
        <form id="rate-volunteer-form" onSubmit={handleRatingSubmit} className="space-y-4 text-xs">
          {ratingError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {ratingError}
            </div>
          )}
          <div className="text-center space-y-1">
            <p className="font-bold text-sm text-gray-900 dark:text-dark-text">
              {volunteer.name}
            </p>
            <p className="text-gray-500 dark:text-dark-muted">
              Delivery Task: <strong className="text-gray-800 dark:text-dark-text">{listing?.title || "Food Delivery"}</strong>
            </p>
          </div>

          {/* Interactive 5-Star Selection */}
          <div className="flex flex-col items-center gap-1.5 py-2">
            <div className="flex items-center gap-2 text-2xl">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setSelectedRating(star)}
                  onMouseEnter={() => setRatingHover(star)}
                  onMouseLeave={() => setRatingHover(0)}
                  className="cursor-pointer transition-transform hover:scale-125 focus:outline-none"
                >
                  <StarSolidIcon
                    className={clsx(
                      "w-8 h-8 transition-colors",
                      star <= (ratingHover || selectedRating)
                        ? "text-amber-400 fill-amber-400"
                        : "text-gray-300 dark:text-gray-600"
                    )}
                  />
                </button>
              ))}
            </div>
            <span className="font-bold text-sm text-amber-600 dark:text-amber-400">
              {ratingHover || selectedRating} of 5 Stars
            </span>
          </div>
        </form>
      </Modal>
    </div>
  );
}
