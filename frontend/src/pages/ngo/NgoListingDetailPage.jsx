import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { listingService } from "@services/listingService.js";
import { claimService } from "@services/claimService.js";
import { Button } from "@components/ui/Button.jsx";
import { Badge, StatusBadge } from "@components/ui/Badge.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Textarea } from "@components/ui/Textarea.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import {
  ArrowLeftIcon,
  ClockIcon,
  CalendarIcon,
  ScaleIcon,
  SparklesIcon,
  BuildingOffice2Icon,
  MapPinIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { ListingImageGallery } from "@components/listings/ListingImageGallery.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

import { useAuth } from "@contexts/AuthContext.jsx";

const claimSchema = z.object({
  estimatedBeneficiaries: z.coerce.number().int().min(1, "Enter at least 1"),
  ngoNote: z.string().max(500).optional(),
});

let scriptPromise = null;

const loadRazorpayScript = () => {
  if (window.Razorpay) {
    console.log("[ClaimPayment] window.Razorpay already loaded and available");
    return Promise.resolve(true);
  }

  if (scriptPromise) {
    console.log("[ClaimPayment] Reusing in-flight Razorpay script loading promise");
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve) => {
    console.log("[ClaimPayment] loading Razorpay script: https://checkout.razorpay.com/v1/checkout.js");
    let script = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }

    const timeout = setTimeout(() => {
      console.error("[ClaimPayment] Razorpay script loading timed out after 10s");
      scriptPromise = null;
      resolve(false);
    }, 10000);

    script.onload = () => {
      clearTimeout(timeout);
      if (window.Razorpay) {
        console.log("[ClaimPayment] Razorpay script loaded successfully. window.Razorpay exists.");
        resolve(true);
      } else {
        console.error("[ClaimPayment] Razorpay script loaded but window.Razorpay is undefined");
        scriptPromise = null;
        resolve(false);
      }
    };

    script.onerror = (err) => {
      clearTimeout(timeout);
      console.error("[ClaimPayment] Razorpay script failed to load:", err);
      scriptPromise = null;
      resolve(false);
    };
  });

  return scriptPromise;
};

const getStatusInfo = (status, isExpired) => {
  if (status === "delivered" || status === "picked_up") {
    return { label: status === "delivered" ? "Delivered" : "Picked Up", dot: "bg-[#667052]", text: "text-[#667052]" };
  }
  if (status === "available" && !isExpired) {
    return { label: "Available", dot: "bg-[#A98245]", text: "text-[#A98245]" };
  }
  if (status === "claimed" || status === "assigned") {
    return { label: status === "claimed" ? "Claimed" : "Assigned", dot: "bg-[#173D29]", text: "text-[#1E4631]" };
  }
  if (status === "cancelled" || status === "rejected" || status === "rejected_at_pickup" || status === "ngo_rejected") {
    return { label: status === "cancelled" ? "Cancelled" : "Rejected", dot: "bg-[#A64D45]", text: "text-[#A64D45]" };
  }
  return { label: isExpired ? "Expired" : status, dot: "bg-[#756F67]", text: "text-[#756F67]" };
};

const getImageUrl = (img) => {
  if (!img) return "/food-placeholder.png";
  if (typeof img === "string") return img;
  if (img?.url && typeof img.url === "string") return img.url;
  return "/food-placeholder.png";
};

export default function NgoListingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [claimModal, setClaimModal] = useState(false);
  const [photosModalOpen, setPhotosModalOpen] = useState(false);
  const [agreedDisclaimer, setAgreedDisclaimer] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [pageError, setPageError] = useState("");
  const [claimError, setClaimError] = useState("");
  const activePaymentAttemptRef = useRef(null);

  const {
    register,
    handleSubmit,
    reset: resetForm,
    formState: { errors },
  } = useForm({ resolver: zodResolver(claimSchema) });

  const fetchListing = useCallback(async () => {
    try {
      const res = await listingService.getById(id);
      setListing(res.data.data);
    } catch {
      navigate("/ngo/listings");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchListing();
  }, [fetchListing]);

  const openClaimModal = () => {
    setClaimModal(true);
    setAgreedDisclaimer(false);
    setClaimError("");
    resetForm();
  };

  const submitClaim = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!agreedDisclaimer || claiming) return;

    setClaiming(true);
    setClaimError("");
    setPageError("");

    // Free item check using authoritative listing price: bypass Razorpay completely
    const listingPrice = Number(listing?.price || 0);
    if (listingPrice <= 0) {
      try {
        await claimService.submit({
          listingId: id,
          estimatedBeneficiaries: listing?.quantity || 10,
        });
        setClaimModal(false);
        fetchListing();
      } catch (err) {
        setClaimError(err.response?.data?.message || "Failed to submit claim.");
      } finally {
        setClaiming(false);
      }
      return;
    }

    // Paid item flow: create synchronous attempt-scoped tracking object
    const attemptId = Date.now() + "_" + Math.random().toString(36).substring(2, 9);
    const currentAttempt = {
      id: attemptId,
      orderId: null,
      successReceived: false,
      verificationStarted: false,
      cancelled: false,
    };
    activePaymentAttemptRef.current = currentAttempt;

    try {
      const res = await claimService.initiatePayment(id);
      const initData = res.data?.data;

      if (!initData?.requiresPayment) {
        await claimService.submit({
          listingId: id,
          estimatedBeneficiaries: listing?.quantity || 10,
        });
        setClaimModal(false);
        fetchListing();
        setClaiming(false);
        return;
      }

      const keyId = initData.keyId;
      const order = initData.order;

      if (!keyId || !order?.id || !order?.amount || order.amount <= 0) {
        if (!currentAttempt.successReceived && !currentAttempt.cancelled) {
          currentAttempt.cancelled = true;
          try {
            await claimService.cancelReservation(id, order?.id || null);
          } catch (_) {}
        }
        setClaimError("Invalid payment initialization parameters received from server.");
        setClaiming(false);
        return;
      }

      currentAttempt.orderId = order.id;

      // Close ResQBite claim modal immediately once reservation/order creation succeeds
      setClaimModal(false);

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || typeof window.Razorpay !== "function") {
        if (!currentAttempt.successReceived && !currentAttempt.cancelled) {
          currentAttempt.cancelled = true;
          try {
            await claimService.cancelReservation(id, currentAttempt.orderId);
          } catch (_) {}
        }
        setPageError("Failed to load Razorpay SDK. Please check your network connection.");
        setClaiming(false);
        fetchListing();
        return;
      }

      const options = {
        key: keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        order_id: order.id,
        name: "ResQBite",
        description: "Food Claim Payment",
        handler: async function (response) {
          if (!response?.razorpay_payment_id) {
            console.error("[ClaimPayment] Handler invoked without razorpay_payment_id:", response);
            return;
          }

          // B. Synchronously mark attempt as success-received BEFORE any await
          currentAttempt.successReceived = true;
          currentAttempt.verificationStarted = true;

          try {
            await claimService.verifyPayment({
              listingId: id,
              estimatedBeneficiaries: listing?.quantity || 10,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setListing(prev => prev ? { ...prev, status: "claimed" } : prev);
            fetchListing();
          } catch (err) {
            console.error("[ClaimPayment] Verification error:", err);
            // Invariant: Once success callback with payment ID is received, NEVER call cancelReservation().
            // If backend returned a definitive rejection response (4xx/5xx):
            const isDefinitiveError = Boolean(err.response?.data?.message);
            if (isDefinitiveError) {
              const msg = err.response.data.message;
              const errs = err.response.data.errors;
              setPageError(Array.isArray(errs) ? errs.join(" • ") : msg);
            } else {
              // Transport/network error: keep reservation recoverable for existing reconciliation
              setPageError(
                "Payment received, but verification encountered a network issue. Please do not re-pay; your claim will be reconciled."
              );
            }
            fetchListing();
          } finally {
            setClaiming(false);
          }
        },
        modal: {
          ondismiss: async function () {
            // C. Once success callback was received, ondismiss MUST NOT cancel/release reservation
            if (currentAttempt.successReceived) {
              return;
            }
            // Ignore if this attempt is no longer active or already cancelled
            if (activePaymentAttemptRef.current !== currentAttempt || currentAttempt.cancelled) {
              return;
            }
            currentAttempt.cancelled = true;
            try {
              await claimService.cancelReservation(id, currentAttempt.orderId);
            } catch (_) {}
            setClaiming(false);
            fetchListing();
          },
        },
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        theme: {
          color: "#173D29",
        },
      };

      let rzp;
      try {
        rzp = new window.Razorpay(options);
        rzp.on("payment.failed", async function (response) {
          console.error("[ClaimPayment] Razorpay payment.failed:", response?.error?.description);
          // Only release if NO success callback has been received for this attempt
          if (currentAttempt.successReceived) {
            return;
          }
          if (activePaymentAttemptRef.current !== currentAttempt || currentAttempt.cancelled) {
            return;
          }
          currentAttempt.cancelled = true;
          try {
            await claimService.cancelReservation(id, currentAttempt.orderId);
          } catch (_) {}
          setPageError(response?.error?.description || "Payment failed. Reservation released.");
          setClaiming(false);
          fetchListing();
        });
        rzp.open();
      } catch (openErr) {
        console.error("[ClaimPayment] Razorpay open failed:", openErr);
        if (!currentAttempt.successReceived && !currentAttempt.cancelled) {
          currentAttempt.cancelled = true;
          try {
            await claimService.cancelReservation(id, currentAttempt.orderId);
          } catch (_) {}
        }
        setPageError("Failed to open payment checkout. Reservation released.");
        setClaiming(false);
        fetchListing();
      }
    } catch (err) {
      console.error("[ClaimPayment] initiatePayment exception:", err);
      if (currentAttempt && !currentAttempt.successReceived && !currentAttempt.cancelled && currentAttempt.orderId) {
        currentAttempt.cancelled = true;
        try {
          await claimService.cancelReservation(id, currentAttempt.orderId);
        } catch (_) {}
      }
      const msg = err.response?.data?.message;
      const errs = err.response?.data?.errors;
      const errMsg = Array.isArray(errs) ? errs.join(" • ") : msg || "Claim failed.";
      setClaimError(errMsg);
      setPageError(errMsg);
      setClaiming(false);
      fetchListing();
    }
  };


  if (loading) return <PageLoader />;
  if (!listing) return null;

  const isAvailable = listing.status === "available";
  const isExpired = listing.expiresAt && new Date(listing.expiresAt) < new Date();
  const statusInfo = getStatusInfo(listing.status, isExpired);
  const dietaryLabel = listing.isVegan ? "Vegan" : listing.isHalal ? "Halal" : listing.isVegetarian ? "Vegetarian" : "Non-Vegetarian";
  const firstImageUrl = getImageUrl(listing.images?.[0]);

  return (
    <div className="w-full max-w-[900px] mx-auto space-y-6 pb-16 px-4 sm:px-6 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* ── Page Header Row ────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          onClick={() => navigate("/ngo/listings")}
          className="p-2.5 rounded-xl text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
          title="Back to Browse Listings"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>

        {/* Top-Right Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap sm:self-start">
          {listing.images?.length > 0 && (
            <button
              type="button"
              onClick={() => setPhotosModalOpen(true)}
              className="inline-flex items-center justify-center bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] font-semibold px-4 h-[42px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Photos</span>
            </button>
          )}

          {isAvailable && !isExpired && (
            <button
              type="button"
              onClick={openClaimModal}
              className="inline-flex items-center justify-center bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold px-6 h-[42px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
            >
              <span>Claim</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 1. Compact Listing Hero Card ───────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-4 sm:p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
        <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-5">
          {/* Food Image / Placeholder */}
          {firstImageUrl ? (
            <img
              src={firstImageUrl}
              alt={listing.title}
              className="w-24 h-24 sm:w-28 sm:h-28 object-cover rounded-xl border border-[#E8E2D8] dark:border-dark-border flex-shrink-0"
            />
          ) : (
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border flex flex-col items-center justify-center text-[#1E4631] flex-shrink-0">
              <SparklesIcon className="w-7 h-7 mb-1 opacity-80" />
              <span className="text-[11px] font-semibold tracking-wide">Food Listing</span>
            </div>
          )}

          {/* Hero Information */}
          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2.5 w-full">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight truncate">
                {listing.title}
              </h2>

              {/* Status Badge */}
              <div className="inline-flex items-center gap-2 self-center sm:self-auto bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border px-3 py-1 rounded-full">
                <span className={clsx("w-2 h-2 rounded-full", statusInfo.dot)} />
                <span className={clsx("text-xs font-semibold tracking-tight capitalize", statusInfo.text)}>
                  {statusInfo.label}
                </span>
              </div>
            </div>

            {listing.description && (
              <p className="text-xs text-[#756F67] dark:text-dark-muted leading-relaxed line-clamp-2">
                {listing.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. Listing Information (Compact 2-Column Grid) ──────────────────── */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-6 sm:p-8 shadow-[0_4px_16px_rgba(28,28,27,0.05)] space-y-4">
        <h3 className="font-serif text-xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
          Listing Information
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Category */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Category</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1 capitalize">
              {listing.category ? listing.category.replace("_", " ") : "—"}
            </span>
          </div>

          {/* Dietary Type */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Dietary Type</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
              {dietaryLabel}
            </span>
          </div>

          {/* Quantity */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Quantity</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
              {listing.quantity} {listing.quantityUnit}
            </span>
          </div>

          {/* Price */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Price</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
              {listing.price > 0 ? (
                <span className="text-[#173D29] font-bold">₹{listing.price}</span>
              ) : (
                <span className="text-[#1F2420] dark:text-dark-text font-semibold">Free Donation</span>
              )}
            </span>
          </div>


          {/* Serving Temperature */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Serving Temp</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1 capitalize">
              {listing.servingTemperature ? listing.servingTemperature.replace("_", " ") : "Room Temperature"}
            </span>
          </div>

          {/* Expires At */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">
              {isExpired ? "Expired At" : "Expires At"}
            </span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
              {listing.expiresAt ? format(new Date(listing.expiresAt), "dd MMM yyyy, hh:mm a") : "—"}
            </span>
          </div>

          {/* Posted Date */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl">
            <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Posted Date</span>
            <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
              {listing.createdAt ? format(new Date(listing.createdAt), "dd MMM yyyy") : "—"}
            </span>
          </div>

          {/* Donor Organization Name */}
          {listing.donorId && (
            <div className="p-4 bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl sm:col-span-2">
              <span className="block text-xs font-medium text-[#756F67] dark:text-dark-muted">Donor Organization</span>
              <span className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mt-1">
                {listing.donorId.organizationName || listing.donorId.name}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Claim modal */}
      <Modal
        isOpen={claimModal}
        onClose={() => setClaimModal(false)}
        title={`Claim: ${listing.title}`}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setClaimModal(false)}
              className="px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              form="ngo-claim-form"
              type="submit"
              disabled={!agreedDisclaimer || claiming}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#173D29] hover:bg-[#1E4631] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all cursor-pointer shadow-xs"
            >
              {claiming ? "Claiming..." : "Claim"}
            </button>
          </>
        }
      >
        <form
          id="ngo-claim-form"
          onSubmit={submitClaim}
          className="space-y-4"
          noValidate
        >
          {claimError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {claimError}
            </div>
          )}
          {/* Mandatory Food Safety Disclaimer */}
          <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-4 space-y-2.5 text-xs text-[#1F2420] dark:text-dark-text">
            <h4 className="font-serif font-bold flex items-center gap-1.5 text-sm text-[#1E4631] dark:text-dark-text">
              <span>⚠️</span> Food Safety Disclaimer
            </h4>
            <p className="leading-relaxed text-[#756F67] dark:text-dark-muted">
              ResQBite is a platform that connects food donors, NGOs, and volunteers to reduce food waste. ResQBite does not inspect, certify, or guarantee the quality, freshness, safety, hygiene, or suitability of any donated food.
            </p>
            <p className="font-semibold text-[#1F2420] dark:text-dark-text pt-1">
              By claiming this donation, your organization confirms that:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-1 leading-relaxed text-[#756F67] dark:text-dark-muted">
              <li>You will inspect the food upon delivery before accepting it.</li>
              <li>You accept full responsibility for determining whether the food is safe for consumption.</li>
              <li>You understand that ResQBite, the donor, and the volunteer are not liable for food rejected due to quality concerns after inspection.</li>
              <li>If the food appears spoiled, contaminated, tampered with, or unsafe, you will reject the donation.</li>
              <li>If the food is brough in delivery agent's food dishes , which remain their property and must be emptied and returned on delivery.</li>

            </ul>
            <label className="flex items-start gap-2.5 pt-2 cursor-pointer group border-t border-[#C2D4C8] dark:border-dark-border">
              <input
                type="checkbox"
                checked={agreedDisclaimer}
                onChange={(e) => setAgreedDisclaimer(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#E8E2D8] accent-[#173D29] focus:ring-[#173D29] flex-shrink-0 cursor-pointer"
              />
              <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text group-hover:text-[#1E4631] transition-colors">
                I have read and agree to the Food Safety Disclaimer.
              </span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Food Photos Modal Popup (Pure Black Gallery, No White Header) */}
      <Modal
        isOpen={photosModalOpen}
        onClose={() => setPhotosModalOpen(false)}
        title={null}
        size="md"
        bodyClassName="p-0 bg-gray-950"
      >
        <ListingImageGallery
          images={listing.images}
          title={listing.title}
          onClose={() => setPhotosModalOpen(false)}
        />
      </Modal>
    </div>
  );
}
