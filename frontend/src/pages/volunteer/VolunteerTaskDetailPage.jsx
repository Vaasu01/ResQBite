import { useEffect, useState, useCallback, useRef } from "react";
import { STIPEND_BASE, STIPEND_PER_KM, DEFAULT_NGO_CAPACITY } from "@utils/constants.js";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { claimService } from "@services/claimService.js";
import { authService } from "@services/authService.js";
import { Button } from "@components/ui/Button.jsx";
import { Badge, StatusBadge } from "@components/ui/Badge.jsx";
import { Card, CardHeader } from "@components/ui/Card.jsx";
import { Modal, ConfirmModal } from "@components/ui/Modal.jsx";
import { VolunteerPickupResponsibilityModal } from "@components/volunteer/VolunteerPickupResponsibilityModal.jsx";
import { VolunteerInspectionModal } from "@components/volunteer/VolunteerInspectionModal.jsx";
import { RejectionDetailsModal } from "@components/common/RejectionDetailsModal.jsx";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { Input } from "@components/ui/Input.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { TaskRouteMap } from "@components/map/TaskRouteMap.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { useDeliveryTracking } from "@hooks/useDeliveryTracking.js";
import {
  MapPinIcon,
  PhoneIcon,
  BuildingOffice2Icon,
  TruckIcon,
  CheckBadgeIcon,
  CameraIcon,
  UserGroupIcon,
  SparklesIcon,
  ScaleIcon,
  ClockIcon,
  CalendarIcon,
  DocumentCheckIcon,
  BanknotesIcon,
  KeyIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  PhotoIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { ListingImageGallery } from "@components/listings/ListingImageGallery.jsx";
import { formatDistanceToNow, format } from "date-fns";
import clsx from "clsx";
import { formatAddress, calculateHaversineKm, calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import { useAuth } from "@contexts/AuthContext.jsx";
import { useGeolocation } from "@hooks/useGeolocation.js";
import { reportService } from "@services/reportService.js";

export default function VolunteerTaskDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { coords, getLocation, isGpsAvailable, loading: geoLoading } = useGeolocation();
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [reportError, setReportError] = useState("");
  const [deliverError, setDeliverError] = useState("");
  const [pickupError, setPickupError] = useState("");
  const [calculatedTripKm, setCalculatedTripKm] = useState(null);

  // Inspection, Pickup & self-assign modals & OTP state
  const [inspectionModal, setInspectionModal] = useState(false);
  const [pickupModal, setPickupModal] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [foodPhotosModal, setFoodPhotosModal] = useState(false);
  const [pickupOtpInput, setPickupOtpInput] = useState("");
  const [actioning, setActioning] = useState(false);

  // Delivery modal
  const [deliverModal, setDeliverModal] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const fileRef = useRef(null);
  const { register, handleSubmit, reset } = useForm();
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

  // Two-Step NGO Report modals
  const [reportNoticeModal, setReportNoticeModal] = useState(false);
  const [reportFormModal, setReportFormModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [hasReported, setHasReported] = useState(false);

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportReason || !reportReason.trim()) {
      setReportError("Please enter a reason for reporting the recipient.");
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
      if (!silent) setPageError("Task details not found.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchClaim(); }, [fetchClaim]);

  // Light poll every 5 seconds so the volunteer rating badge (admin Delivery Agent card)
  // updates instantly when the NGO submits a rating.
  useEffect(() => {
    const interval = setInterval(() => fetchClaim(true), 5000);
    return () => clearInterval(interval);
  }, [fetchClaim]);

  const handleSelfAssign = async () => {
    setActioning(true);
    try {
      const isAccurate = !coords?.accuracy || coords.accuracy <= 1000;
      const initialLocation = isAccurate && coords?.lat && coords?.lng ? { lat: coords.lat, lng: coords.lng } : null;

      // Calculate acceptance-time distance: agent GPS → pickup → drop-off
      // This becomes the frozen totalTripDistance stored on the claim.
      // Uses refs populated from render-time pickupData/ngoData so this
      // function (above early returns) can access the latest coordinates.
      let acceptanceDistance = null;
      let acceptanceStipend = null;
      const pData = pickupDataRef.current;
      const nData = ngoDataRef.current;
      if (initialLocation && pData?.lat && pData?.lng && nData?.lat && nData?.lng) {
        const leg1 = calculateRoadDistanceKm(initialLocation.lat, initialLocation.lng, pData.lat, pData.lng);
        const leg2 = calculateRoadDistanceKm(pData.lat, pData.lng, nData.lat, nData.lng);
        const total = Math.round((leg1 + leg2) * 10) / 10;
        if (total > 0) {
          acceptanceDistance = total;
          acceptanceStipend = STIPEND_BASE + Math.round(total * STIPEND_PER_KM);
        }
      }

      await claimService.selfAssign(id, {
        initialLocation,
        ...(acceptanceDistance != null && {
          totalTripDistance: acceptanceDistance,
          stipendAmount: acceptanceStipend,
        }),
      });
      setAssignModal(false);
      fetchClaim();
    } catch (err) {
      setPageError(err.response?.data?.message || "Failed to accept task.");
    } finally {
      setActioning(false);
    }
  };

  const handlePickupDirect = async () => {
    setActioning(true);
    setPickupError("");
    setPageError("");
    try {
      await claimService.markPickedUp(id);
      setInspectionModal(false);
      setPickupModal(false);
      setPickupOtpInput("");
      fetchClaim(true); // silent — no spinner flash
    } catch (err) {
      setPickupError(err.response?.data?.message || "Failed to mark pickup.");
      setPageError(err.response?.data?.message || "Failed to mark pickup.");
    } finally {
      setActioning(false);
    }
  };

  const handlePickup = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    handlePickupDirect();
  };

  const handleFoodRejected = async (formData, resetFn) => {
    setActioning(true);
    setPageError("");
    try {
      await claimService.rejectPickup(id, formData);
      // Close modal and reset immediately — don't wait for fetchClaim
      setInspectionModal(false);
      if (resetFn) resetFn();
      fetchClaim(true); // silent refresh — no spinner flash
    } catch (err) {
      setPageError(err.response?.data?.message || "Rejection submission failed.");
    } finally {
      setActioning(false);
    }
  };

  const handleDeliver = async (data) => {
    setDeliverError("");
    const expectedDeliveryOtp = claim?.deliveryOtp;
    if (!expectedDeliveryOtp) {
      setDeliverError("No OTP has been sent yet. Please send the OTP to the recipient first.");
      return;
    }
    if (!data.deliveryOtp || data.deliveryOtp.trim() !== String(expectedDeliveryOtp).trim()) {
      setDeliverError("Invalid Delivery OTP. Please ask the recipient to read you the correct code.");
      return;
    }

    const benCount = parseInt(data.actualBeneficiaries, 10);
    if (!data.actualBeneficiaries || isNaN(benCount) || benCount < 1) {
      setDeliverError("Please enter valid estimated beneficiaries served.");
      return;
    }
    const maxBen = ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY;
    if (benCount > maxBen) {
      setDeliverError(`Estimated beneficiaries cannot exceed ${maxBen} (recipient's registered daily capacity).`);
      return;
    }

    setActioning(true);
    try {
      const formData = new FormData();
      formData.append("actualBeneficiaries", benCount);
      if (data.volunteerNote) formData.append("volunteerNote", data.volunteerNote);
      if (proofFile) formData.append("proof", proofFile);
      await claimService.markDelivered(id, formData);
      setDeliverModal(false);
      reset();
      setProofFile(null);
      setProofPreview(null);
      setDeliveryOtpSent(false);
      fetchClaim();
    } catch (err) {
      const errMsg = err.response?.data?.message || "";
      if (errMsg.toLowerCase().includes("delivered")) {
        setDeliverModal(false);
        reset();
        setProofFile(null);
        setProofPreview(null);
        fetchClaim();
      } else {
        setDeliverError(errMsg || "Delivery update failed.");
      }
    } finally {
      setActioning(false);
    }
  };

  const handleProofSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  };

  // Stable refs for acceptance-time distance calculation.
  // These are updated whenever claim data changes, so handleSelfAssign
  // (defined above early returns) can access the latest pickup/NGO coords.
  const pickupDataRef = useRef(null);
  const ngoDataRef    = useRef(null);
  const lastUpdateRef = useRef(0);

  // Broadcast volunteer driver's live GPS coordinates to backend database so NGO and Donor map views update live in real-time
  useEffect(() => {
    if (!coords?.lat || !coords?.lng) return;
    const now = Date.now();
    if (now - lastUpdateRef.current < 4000) return;
    lastUpdateRef.current = now;

    authService.updateProfile({
      location: {
        type: "Point",
        coordinates: [coords.lng, coords.lat],
      },
    }).catch(() => {});
  }, [coords?.lat, coords?.lng]);

  const { deviceGps, isDeviceGpsAvailable } = useDeliveryTracking(claim, (updated) => setClaim(updated));

  // Keep coords in a ref so handleRouteCalculated can read the latest GPS
  // without being in its dependency array (which would recompute the route
  // on every GPS tick and cause an infinite re-render loop).
  const coordsRef = useRef(coords);
  useEffect(() => { coordsRef.current = coords; }, [coords]);

  // ── useCallback hooks MUST stay above all early returns (Rules of Hooks) ──
  const handleRouteCalculated = useCallback(async (stats) => {
    const dist = parseFloat(stats.totalTripKm);
    if (!isNaN(dist) && dist > 0) {
      setCalculatedTripKm(dist);
      // Only lock the trip AFTER the volunteer has accepted (is assigned).
      // Never store preview distance calculated while viewing an unassigned task.
      const claimIsAssigned = claim?.volunteerId && claim?.status !== "pending" && claim?.status !== "confirmed";
      if (claim?._id && claimIsAssigned && !claim?.initialCalculationDone) {
        try {
          const c = coordsRef.current;
          const isAccurate = !c?.accuracy || c.accuracy <= 1000;
          const stipend = STIPEND_BASE + Math.round(dist * STIPEND_PER_KM);
          await claimService.lockTrip(claim._id, {
            totalTripDistance: dist,
            stipendAmount: stipend,
            initialLocation: isAccurate && c?.lat && c?.lng ? { lat: c.lat, lng: c.lng } : null,
          });
        } catch (_) {}
      }
    }
  }, [claim?._id, claim?.volunteerId, claim?.status, claim?.initialCalculationDone]);

  if (loading) return <PageLoader />;
  if (!claim) {
    return (
      <div className="p-12 text-center space-y-4">
        <p className="text-gray-500 dark:text-dark-muted font-medium">Task details not found or unavailable.</p>
        <button
          onClick={() => navigate("/volunteer/tasks")}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs rounded-xl transition-all"
        >
          Back to Tasks
        </button>
      </div>
    );
  }

  const claimStatus = claim?.status || "pending";
  const listing = typeof claim?.listingId === "object" && claim?.listingId ? claim.listingId : {};
  const ngo = typeof claim?.ngoId === "object" && claim?.ngoId ? claim.ngoId : {};
  const donor = (typeof listing?.donorId === "object" && listing?.donorId) ? listing.donorId : ((typeof claim?.donorId === "object" && claim?.donorId) ? claim.donorId : {});
  const donorEmail = donor?.email || "";

  const hoursLeft = listing?.expiresAt
    ? (new Date(listing.expiresAt) - Date.now()) / 3600000
    : null;

  const foodPrice = (typeof listing?.price === "number" && listing.price > 0)
    ? listing.price
    : (claim?.paymentDetails?.totalAmount || 0);
  const foodQty = Number(listing?.quantity) || 0;
  const foodUnitPrice = foodQty > 0 ? Math.round(foodPrice / foodQty) : foodPrice;
  const foodUnitLabel = listing?.quantityUnit
    ? listing.quantityUnit.replace(/portions/i, "portion").replace(/pieces/i, "piece").replace(/boxes/i, "box").replace(/bags/i, "bag").replace(/litres/i, "litre")
    : "unit";

  // 1. Pickup location (chosen by donor at time of food listing)
  const getPickupLocation = () => {
    const lCoords = listing?.location?.coordinates;
    if (Array.isArray(lCoords) && lCoords.length === 2 && (lCoords[0] !== 0 || lCoords[1] !== 0)) {
      return { lat: lCoords[1], lng: lCoords[0] };
    }
    const dCoords = donor?.location?.coordinates;
    if (Array.isArray(dCoords) && dCoords.length === 2 && (dCoords[0] !== 0 || dCoords[1] !== 0)) {
      return { lat: dCoords[1], lng: dCoords[0] };
    }
    return null;
  };

  const pickupLoc = getPickupLocation();
  const pickupData = pickupLoc ? {
    lat: pickupLoc.lat,
    lng: pickupLoc.lng,
    name: donor?.organizationName || donor?.name || "Donor Pickup Location",
    address: formatAddress(listing?.pickupAddress) || formatAddress(donor?.address) || "Pickup Address",
    phone: donor?.phone,
  } : null;

  // 2. Drop-off location (NGO location taken during registration)
  const getNgoLocation = () => {
    const nCoords = ngo?.location?.coordinates;
    if (Array.isArray(nCoords) && nCoords.length === 2 && (nCoords[0] !== 0 || nCoords[1] !== 0)) {
      return { lat: nCoords[1], lng: nCoords[0] };
    }
    const nestedCoords = listing?.ngoId?.location?.coordinates;
    if (Array.isArray(nestedCoords) && nestedCoords.length === 2 && (nestedCoords[0] !== 0 || nestedCoords[1] !== 0)) {
      return { lat: nestedCoords[1], lng: nestedCoords[0] };
    }
    return null; // no real coordinates — map will not draw a route to an unknown location
  };

  const ngoLoc = getNgoLocation();
  const ngoData = ngoLoc ? {
    lat: ngoLoc.lat,
    lng: ngoLoc.lng,
    name: ngo?.organizationName || ngo?.name || "Recipient Drop-off",
    address: formatAddress(ngo?.address) || formatAddress(listing?.ngoId?.address) || "Recipient Address",
    phone: ngo?.phone || listing?.ngoId?.phone,
  } : null;

  // Keep refs in sync so handleSelfAssign (above early returns) can read them
  pickupDataRef.current = pickupData;
  ngoDataRef.current    = ngoData;

  const volunteer = claim?.volunteerId || user || {};
  const isDelivered = claimStatus === "delivered";
  const isPickedUp = ["picked_up"].includes(claimStatus);

  // STRICT LIVE-TRACKING LOCATION SOURCE PRECEDENCE:
  // 1. CURRENT GPS LOCATION (fresh browser GPS fix when GPS is currently available)
  // 2. LAST PERSISTED VOLUNTEER LOCATION (when GPS becomes unavailable)
  // 3. NULL
  // FORBIDDEN: NO DEFAULT_MAP_CENTER, NO Bengaluru, NO Mysuru, NO user.location.coordinates,
  // NO profile coordinates, NO registration/donor/recipient/listing/task coordinates, NO guessed coords.
  const freshCurrentGpsCoords = (() => {
    if (coords && typeof coords.lat === "number" && typeof coords.lng === "number") {
      return { lat: coords.lat, lng: coords.lng };
    }
    if (deviceGps && typeof deviceGps.lat === "number" && typeof deviceGps.lng === "number") {
      return { lat: deviceGps.lat, lng: deviceGps.lng };
    }
    return null;
  })();

  const currentGpsCoords = (isGpsAvailable || isDeviceGpsAvailable) && freshCurrentGpsCoords
    ? freshCurrentGpsCoords
    : null;

  const persistedCoords = (() => {
    const pLoc = claim?.currentVolunteerLocation || claim?.initialVolunteerLocation;
    if (pLoc && typeof pLoc.lat === "number" && typeof pLoc.lng === "number" && pLoc.lat !== 0 && pLoc.lng !== 0) {
      return { lat: pLoc.lat, lng: pLoc.lng };
    }
    return null;
  })();

  // Exact conceptual precedence:
  // if (currentGpsIsAvailable && currentGpsCoordinatesExist) {
  //     use currentGpsCoordinates;
  // } else if (persistedVolunteerLocationExists) {
  //     use persistedVolunteerLocation;
  // } else {
  //     use null;
  // }
  const effectiveVolunteerCoords = (() => {
    if (user?.role === "volunteer") {
      if ((isGpsAvailable || isDeviceGpsAvailable) && currentGpsCoords) {
        return currentGpsCoords;
      } else if (persistedCoords) {
        return persistedCoords;
      } else {
        return null;
      }
    }
    // Remote viewers (Admin, etc.) see last persisted volunteer location
    if (persistedCoords) {
      return persistedCoords;
    }
    return null;
  })();

  const rawVLat = effectiveVolunteerCoords?.lat ?? null;
  const rawVLng = effectiveVolunteerCoords?.lng ?? null;

  // Only show the volunteer marker when a volunteer is actually assigned and
  // we have a real location for them. For unassigned tasks pass null so the map
  // renders a clean single-leg Pickup → NGO route with no extra marker.
  const hasRealVolunteerPos = rawVLat !== null && rawVLat !== undefined && !isNaN(rawVLat) && rawVLat !== 0
    && rawVLng !== null && rawVLng !== undefined && !isNaN(rawVLng) && rawVLng !== 0;

  const isAssigned = Boolean(claim?.volunteerId);

  // STATE A (unassigned): Volunteer browsing sees their own GPS → Pickup → NGO as a preview.
  // The status "confirmed"/"pending" makes TaskRouteMap route Vol→Pickup→NGO.
  // STATE B (assigned): Show the assigned volunteer's live/last-known position.
  // Pass null only when we have no usable GPS at all.
  const TERMINAL_STATUSES = ["delivered", "rejected", "rejected_at_pickup", "ngo_rejected", "cancelled", "expired"];
  const isTerminalStatus = TERMINAL_STATUSES.includes(claimStatus);

  const volunteerData = (() => {
    // Terminal state — hide yellow dot on all maps including the volunteer's own view
    if (isTerminalStatus) return null;

    if (isAssigned) {
      if (!hasRealVolunteerPos) return null;
      return {
        lat: rawVLat,
        lng: rawVLng,
        initialLat: claim?.initialVolunteerLocation?.lat ?? rawVLat,
        initialLng: claim?.initialVolunteerLocation?.lng ?? rawVLng,
        name: volunteer?.name || user?.name || "Delivery Agent",
        phone: volunteer?.phone || user?.phone,
        status: claimStatus,
      };
    }

    // Pre-assignment preview: ONLY for volunteers browsing open tasks.
    // Admin, Donor, and Recipient must never see a GPS-based preview route —
    // they only see the 2-point Pickup→Dropoff route until a real agent is assigned.
    if (user?.role !== "volunteer") return null;

    if ((!isGpsAvailable && !isDeviceGpsAvailable) || !currentGpsCoords) return null;

    return {
      lat: currentGpsCoords.lat,
      lng: currentGpsCoords.lng,
      name: user?.name || "You",
      phone: user?.phone,
      status: claimStatus,
    };
  })();

  const deliveryRoadDistanceKm = (pickupData?.lat && pickupData?.lng && ngoData?.lat && ngoData?.lng)
    ? calculateRoadDistanceKm(pickupData.lat, pickupData.lng, ngoData.lat, ngoData.lng)
    : (claim?.distanceKm || claim?.estimatedDistanceKm || 5.0);

  const calculatedKmNum = typeof calculatedTripKm === "number"
    ? calculatedTripKm
    : (typeof calculatedTripKm === "object" && calculatedTripKm !== null)
    ? calculatedTripKm.totalTripKm
    : null;

  // Authoritative values come from the DB (frozen at acceptance).
  // Before acceptance: totalTripKm is a live preview; stipendAmount is estimated.
  const claimIsAssigned = Boolean(claim?.volunteerId) && !["pending", "confirmed"].includes(claimStatus);

  const totalTripKm = typeof claim?.totalTripDistance === "number" && !isNaN(claim.totalTripDistance)
    ? claim.totalTripDistance                        // ← frozen DB value (post-acceptance)
    : typeof claim?.distanceKm === "number" && !isNaN(claim.distanceKm)
    ? claim.distanceKm
    : (typeof calculatedKmNum === "number" && !isNaN(calculatedKmNum) ? calculatedKmNum : (typeof deliveryRoadDistanceKm === "number" ? deliveryRoadDistanceKm : 5.0));

  // Stipend: use DB value if frozen, else calculate from trip distance.
  // Always shows even pre-acceptance so volunteer sees an estimate.
  const stipendAmount = typeof claim?.stipendAmount === "number" && !isNaN(claim.stipendAmount)
    ? claim.stipendAmount
    : (STIPEND_BASE + Math.round(totalTripKm * STIPEND_PER_KM));
  const deliveryRejectionOtp = claim?.deliveryRejectionOtp;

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
    const status = claimStatus;
    const volunteer = claim?.volunteerId;

    const claimedTime = getStepTime(claim?.claimedAt || claim?.createdAt);
    const assignedTime = getStepTime(claim?.assignedAt || (volunteer ? (claim?.createdAt || claim?.updatedAt) : null));
    const pickedUpTime = getStepTime(claim?.pickedUpAt || claim?.pickupInspectionVerifiedAt || (["picked_up", "delivered", "ngo_rejected"].includes(status) ? claim?.updatedAt : null));
    const deliveredTime = getStepTime(claim?.deliveredAt || (status === "delivered" ? claim?.updatedAt : null));
    const rejectedTime = getStepTime(claim?.rejectedAt || claim?.pickupRejectionVerifiedAt || claim?.ngoRejectionVerifiedAt || claim?.updatedAt);
    const expiredTime = getStepTime(listing?.expiresAt || claim?.updatedAt);
    const cancelledTime = getStepTime(claim?.cancelledAt || claim?.updatedAt);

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
    if (!volunteer && (status === "expired" || (listing?.expiresAt && new Date(listing.expiresAt) <= new Date() && status !== "delivered"))) {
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

  const isUnassigned = (["pending", "confirmed"].includes(claimStatus) || !claim?.volunteerId) && claimStatus !== "delivered" && claimStatus !== "cancelled";

  return (
    <div className="w-full space-y-6 pb-10 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* Top Area: Back Button + Title & Status + Photos Button */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5 flex-wrap">
          {/* Back Button */}
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
            title="Back to Deliveries"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>

          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
                {listing?.title || "Delivery Task"}
              </h1>
              <StatusBadge status={isUnassigned ? "open_task" : claim?.status} />
            </div>
          </div>
        </div>

        {/* Action Buttons Row (Photos, Volunteer Actions) */}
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

          {user?.role === "volunteer" && isUnassigned && (
            <button
              type="button"
              onClick={() => setAssignModal(true)}
              className="inline-flex items-center justify-center bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold px-5 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Accept Task</span>
            </button>
          )}
          {user?.role === "volunteer" && claim.status === "assigned" && (
            <button
              type="button"
              onClick={() => setInspectionModal(true)}
              className="inline-flex items-center justify-center bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold px-5 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Pickup</span>
            </button>
          )}
          {user?.role === "volunteer" && claim.status === "picked_up" && (
            <button
              type="button"
              onClick={() => { setDeliverModal(true); reset(); setProofFile(null); setProofPreview(null); }}
              className="inline-flex items-center justify-center bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold px-5 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Confirm Delivery</span>
            </button>
          )}
          {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(claim?.status) && (
            <button
              type="button"
              onClick={() => setRejectionModalOpen(true)}
              className="inline-flex items-center justify-center bg-[#A64D45] hover:bg-[#1E4631] text-white font-semibold px-4 h-[40px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Rejection Details</span>
            </button>
          )}
          {user?.role === "volunteer" && ["delivered", "ngo_rejected"].includes(claim?.status) && (
            <Button
              variant="danger"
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
                        : step.isCancelled
                        ? "bg-[#756F67] text-white"
                        : step.done
                        ? "bg-[#667052] text-white"
                        : claimStatus === step.key || (step.key === "assigned" && isUnassigned)
                        ? "bg-[#173D29] text-white"
                        : "bg-white dark:bg-dark-surface border-2 border-[#E8E2D8] dark:border-dark-border text-[#756F67]"
                    )}>
                      {step.isRejected ? "✕" : step.isCancelled ? "✕" : step.done ? "✓" : i + 1}
                    </div>
                    <span className={clsx(
                      "text-xs mt-1.5 font-semibold tracking-tight whitespace-nowrap text-center",
                      step.isRejected
                        ? "text-[#A64D45]"
                        : step.isCancelled
                        ? "text-[#756F67]"
                        : step.done
                        ? "text-[#667052]"
                        : claimStatus === step.key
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
                        nextDone || step.done ? "bg-[#667052]" : "bg-[#E8E2D8] dark:border-dark-border"
                      )} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hero Section: Interactive Delivery Route Map */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-4 sm:p-4.5 border-b border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <MapPinIcon className="w-5 h-5 text-[#173D29]" />
            <h2 className="font-serif text-lg font-bold text-[#1F2420] dark:text-dark-text">
              Delivery Route & Locations
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium flex-wrap">
            {/* Delivery Stipend */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text font-semibold px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
              <span>Stipend: {claimIsAssigned ? `₹${stipendAmount.toLocaleString()}` : `~₹${stipendAmount.toLocaleString()}`}</span>
            </div>

            {/* Total Trip Distance */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text font-semibold px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
              <span>Total Trip: {totalTripKm > 0 ? `${claimIsAssigned ? "" : "~"}${totalTripKm.toFixed(1)} km` : "N/A"}</span>
            </div>

            {/* Resend delivery OTP to recipient (when picked up) */}
          </div>
        </div>
        <div className="p-3">
          {/* Low accuracy GPS alert */}
          {user?.role === "volunteer" && isGpsAvailable && coords?.accuracy > 500 && (
            <div className="flex items-center gap-2 p-3 mb-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl text-xs text-amber-800 dark:text-amber-300 font-medium">
              <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Low accuracy network location detected (±{coords.accuracy}m). Please step outdoors or enable high-precision GPS on your phone.
              </span>
            </div>
          )}

          <div className="rounded-xl overflow-hidden border border-[#E8E2D8] dark:border-dark-border">
            <ErrorBoundary>
              {user?.role === "volunteer" && !isGpsAvailable ? (
                <div className="flex flex-col items-center justify-center p-8 min-h-[380px] text-center bg-[#FAF7F2] dark:bg-dark-surface rounded-xl">
                  <div className="text-4xl mb-3 select-none">{geoLoading ? "🛰️" : "📍"}</div>
                  <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                    {geoLoading ? "Acquiring GPS location..." : "GPS required"}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm leading-relaxed mb-5 font-medium">
                    {geoLoading ? "Finding your current position to display the delivery route." : "Turn on your device location to continue."}
                  </p>
                  {!geoLoading && (
                    <button
                      type="button"
                      onClick={() => getLocation()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                    >
                      <MapPinIcon className="w-4 h-4" />
                      <span>Turn on GPS</span>
                    </button>
                  )}
                </div>
              ) : pickupData?.lat && pickupData?.lng && ngoData?.lat && ngoData?.lng ? (
                <TaskRouteMap
                  pickup={pickupData}
                  delivery={ngoData}
                  volunteer={volunteerData}
                  height="400px"
                  onRouteCalculated={handleRouteCalculated}
                  routeFrozen={Boolean(claim?.initialCalculationDone && claim?.totalTripDistance)}
                />
              ) : (
                <div className="flex items-center justify-center h-40 text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface rounded-xl">
                  Location data unavailable for this delivery.
                </div>
              )}
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Grid: Food Details | Donor (Pickup) | Recipient (NGO) | Volunteer (Admin Only) */}
      <div className={clsx("grid gap-5", user?.role === "admin" ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-4" : "grid-cols-1 md:grid-cols-3")}>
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
                  {donor.organizationName || donor.name || "Donor Organization"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                <div className="flex items-start gap-2">
                  <MapPinIcon className="w-4 h-4 text-[#173D29] flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#1F2420] dark:text-dark-text block font-semibold">Pickup Address:</strong>
                    <p className="text-[#756F67] dark:text-dark-muted mt-0.5 leading-relaxed">
                      {formatAddress(listing?.pickupAddress) || formatAddress(donor?.address) || "Address Not Specified"}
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

        {/* Card 3: Recipient Details */}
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
                  {ngo.organizationName || ngo.name || "Recipient"}
                </h4>
              </div>

              <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                <div className="flex items-start gap-2">
                  <MapPinIcon className="w-4 h-4 text-[#173D29] flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#1F2420] dark:text-dark-text block font-semibold">Drop-off Address:</strong>
                    <p className="text-[#756F67] dark:text-dark-muted mt-0.5 leading-relaxed">
                      {formatAddress(ngo?.address) || "Shelter Location Specified"}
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
            </div>
          </div>
        </div>

        {/* Card 4: Delivery Agent Details (Admin Only) */}
        {user?.role === "admin" && (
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
                    {volunteer?.name || volunteer?.organizationName || "volunteer"}
                  </h4>
                </div>

                <div className="space-y-2.5 bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border">
                  {/* Rating Badge */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {(() => {
                      const count  = typeof volunteer?.totalRatingsCount === "number" ? volunteer.totalRatingsCount : 0;
                      const rawAvg = volunteer?.averageRating;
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
        )}
      </div>



      {/* Mandatory Volunteer Pickup Responsibility Modal */}
      <VolunteerPickupResponsibilityModal
        isOpen={assignModal}
        onClose={() => setAssignModal(false)}
        onConfirm={handleSelfAssign}
        loading={actioning}
      />

      {/* Pickup Verification Modal */}
      <VolunteerInspectionModal
        isOpen={inspectionModal}
        onClose={() => setInspectionModal(false)}
        onAcceptPickup={handlePickupDirect}
        onFoodRejected={handleFoodRejected}
        onSendOtp={async (type) => { await claimService.resendOtp(id, type); }}
        loading={actioning}
      />

      <RejectionDetailsModal
        isOpen={rejectionModalOpen}
        onClose={() => setRejectionModalOpen(false)}
        claim={claim}
      />

      {/* Pickup Confirmation Modal — OTP sent to donor's email */}
      <Modal
        isOpen={pickupModal}
        onClose={() => { setPickupModal(false); setPickupError(""); }}
        title="🔑 Confirm Hotel Pickup"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setPickupModal(false); setPickupError(""); }}>Cancel</Button>
            <Button form="pickup-form" type="submit" loading={actioning}>Confirm Pickup</Button>
          </>
        }
      >
        <form id="pickup-form" onSubmit={handlePickup} className="space-y-4">
          {pickupError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {pickupError}
            </div>
          )}
          <div className="bg-[#EAF3E8] border border-[#CCE3CD] rounded-xl p-3.5 text-xs text-[#2E6038] space-y-1">
            <p className="font-semibold">📧 The donor was emailed their Pickup OTP when you accepted this task.</p>
            <p>Ask the donor to read you the OTP from their email and click Confirm.</p>
          </div>
        </form>
      </Modal>

      {/* Delivery Confirmation Modal */}
      <Modal
        isOpen={deliverModal}
        onClose={() => { setDeliverModal(false); setDeliveryOtpSent(false); setDeliverError(""); }}
        title="Confirm Delivery"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setDeliverModal(false); setDeliveryOtpSent(false); setDeliverError(""); }}>Cancel</Button>
            <Button form="deliver-form" type="submit" loading={actioning} disabled={!deliveryOtpSent}>Verify & Confirm Delivery</Button>
          </>
        }
      >
        <form id="deliver-form" onSubmit={handleSubmit(handleDeliver)} className="space-y-4">
          {deliverError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {deliverError}
            </div>
          )}
          {/* Step 1: Send OTP button */}
          <button
            type="button"
            disabled={actioning || deliveryOtpSending || deliveryOtpCooldown > 0}
            onClick={async () => {
              if (deliveryOtpSendingRef.current || deliveryOtpCooldown > 0) return;
              deliveryOtpSendingRef.current = true;
              setDeliveryOtpSending(true);
              setDeliverError("");
              try {
                await claimService.resendOtp(id, "delivery");
                setDeliveryOtpSent(true);
                startDeliveryOtpCooldown();
                await fetchClaim(true);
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

          {/* Step 2: Enter OTP from recipient */}
          {deliveryOtpSent && (
            <Input
              label="5-Digit Delivery OTP *"
              type="text"
              maxLength={5}
              placeholder="Enter OTP the recipient reads to you"
              hint="Ask the recipient to check their email and read you the OTP"
              required
              {...register("deliveryOtp", { required: true })}
            />
          )}

          {deliveryOtpSent && (
            <Input
              label={`Estimated Beneficiaries Served (Max ${ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY}) *`}
              type="number"
              min={1}
              max={ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY}
              placeholder="e.g. 35"
              hint={`Number of beneficiaries served (Must be ${ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY} or below)`}
              required
              {...register("actualBeneficiaries", {
                required: "Estimated beneficiaries is required",
                min: { value: 1, message: "Minimum 1 beneficiary required" },
                max: { value: ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY, message: `Maximum limit is ${ngo?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY} beneficiaries` },
              })}
            />
          )}
        </form>
      </Modal>

      {/* ── NGO Report Step 1: Guidelines Notice Modal ────────────────────── */}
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
            You are filing an official platform report regarding <strong>{ngoData.name}</strong> for this delivery (<strong>{listing?.title || "Food Delivery"}</strong>).
          </p>
          <div className="bg-[#E5ECE7] dark:bg-dark-surface p-3.5 rounded-xl border border-[#C2D4C8] dark:border-dark-border space-y-2 text-[#1E4631] dark:text-dark-text">
            <span className="font-bold block text-xs">Important Instructions:</span>
            <ul className="list-disc pl-4 space-y-1 text-[11px] font-medium leading-relaxed">
              <li>Reports are sent directly to RescueBite Platform Administration for investigation.</li>
              <li>Describe specific details regarding your delivery experience with this recipient.</li>
              <li>This report will be kept confidential and will not be displayed on your delivery dashboard.</li>
            </ul>
          </div>
        </div>
      </Modal>

      {/* ── NGO Report Step 2: Form Modal ─────────────────────────────────── */}
      <Modal
        isOpen={reportFormModal}
        onClose={() => { setReportFormModal(false); setReportError(""); }}
        title={`Report: ${ngoData.name}`}
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => { setReportFormModal(false); setReportError(""); }}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:text-[#1E4631] transition-all shadow-xs cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              form="report-ngo-form"
              type="submit"
              disabled={submittingReport}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white transition-all shadow-xs cursor-pointer disabled:opacity-50 text-center"
            >
              {submittingReport ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        }
      >
        <form id="report-ngo-form" onSubmit={handleReportSubmit} className="space-y-4">
          {reportError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {reportError}
            </div>
          )}
          <div className="text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface p-3.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border">
            <span className="font-semibold text-[#1F2420] dark:text-dark-text block mb-0.5">Delivery Task:</span>
            <p className="font-medium text-[#1F2420] dark:text-dark-text">{listing?.title || "Food Delivery"}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">
              Reason for Report *
            </label>
            <textarea
              rows={4}
              required
              placeholder="Describe your delivery experience with this recipient..."
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all"
            />
          </div>
        </form>
      </Modal>

      {/* Food Photos Popup Gallery Modal */}
      <Modal
        isOpen={foodPhotosModal}
        onClose={() => setFoodPhotosModal(false)}
        title={null}
        size="md"
        bodyClassName="p-0 bg-gray-950"
      >
        {listing?.images && listing.images.length > 0 ? (
          <ListingImageGallery
            images={listing.images}
            title={listing?.title}
            onClose={() => setFoodPhotosModal(false)}
          />
        ) : (
          <div className="py-10 text-center space-y-3">
            <PhotoIcon className="w-12 h-12 mx-auto text-gray-300 dark:text-dark-muted" />
            <p className="text-sm font-semibold text-gray-600 dark:text-dark-muted">
              No photos were uploaded for this food listing.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

