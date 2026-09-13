import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { listingService } from "@services/listingService.js";
import { claimService } from "@services/claimService.js";
import { ConfirmModal, Modal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import {
  ArrowLeftIcon,
  SparklesIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { format } from "date-fns";
import { ListingImageGallery } from "@components/listings/ListingImageGallery.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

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
  if (!img) return null;
  if (typeof img === "string") return img;
  if (img?.url && typeof img.url === "string") return img.url;
  return null;
};

export default function DonorListingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState(null);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");

  // Action Modals
  const [deleteModal, setDeleteModal] = useState(false);
  const [cancelModal, setCancelModal] = useState(false);
  const [photosModalOpen, setPhotosModalOpen] = useState(false);
  const [actioning, setActioning] = useState(false);

  const fetchListing = useCallback(async (silent = false) => {
    try {
      const res = await listingService.getById(id);
      setListing(res.data.data);
    } catch {
      if (!silent) {
        navigate("/donor/listings");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id, navigate]);

  const fetchClaims = useCallback(async () => {
    try {
      const res = await claimService.getAll({ limit: 50 });
      const all = res.data.data || [];
      const forThisListing = all.filter((c) => {
        const claimListingId = c.listingId?._id || c.listingId;
        return claimListingId?.toString() === id;
      });
      setClaims(forThisListing);
    } catch {
      // non-fatal
    }
  }, [id]);

  useEffect(() => {
    fetchListing();
    fetchClaims();
    // Poll silently every 8s — no loading flash, existing data stays visible
    const interval = setInterval(() => {
      fetchListing(true);
      fetchClaims();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchListing, fetchClaims]);

  const handleDelete = async () => {
    setActioning(true);
    setActionError("");
    try {
      await listingService.delete(id);
      navigate("/donor/listings");
    } catch (err) {
      setActionError(err.response?.data?.message || "Delete failed.");
    } finally {
      setActioning(false);
      setDeleteModal(false);
    }
  };

  const handleCancel = async () => {
    setActioning(true);
    setActionError("");
    try {
      await listingService.updateStatus(id, "cancelled");
      setCancelModal(false);
      navigate("/donor/listings");
    } catch (err) {
      setActionError(err.response?.data?.message || "Cancel failed.");
    } finally {
      setActioning(false);
    }
  };

  if (loading) return <PageLoader />;
  if (!listing) return null;

  const isExpired = listing.status === "expired" || (listing.expiresAt && new Date(listing.expiresAt) <= new Date());
  const statusInfo = getStatusInfo(listing.status, isExpired);
  const dietaryLabel = listing.isVegan ? "Vegan" : listing.isHalal ? "Halal" : listing.isVegetarian ? "Vegetarian" : "Non-Vegetarian";
  const firstImageUrl = getImageUrl(listing.images?.[0]);

  // Only consider active non-cancelled claims for the "Track Claim" button
  const activeClaim = claims.find((c) => !["cancelled", "rejected", "ngo_rejected"].includes(c.status));

  return (
    <div className="w-full max-w-[900px] mx-auto space-y-6 pb-16 px-4 sm:px-6 animate-fade-up">
      {actionError && (
        <Alert
          type="error"
          message={actionError}
          onDismiss={() => setActionError("")}
        />
      )}
      {/* ── Page Header Row ────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          onClick={() => navigate("/donor/listings")}
          className="p-2.5 rounded-xl text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
          title="Back to My Listings"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>

        {/* Top-Right Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap sm:self-start w-full sm:w-auto justify-end">
          {listing.images?.length > 0 && (
            <button
              type="button"
              onClick={() => setPhotosModalOpen(true)}
              className="inline-flex items-center justify-center bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] font-semibold px-4 h-[42px] rounded-xl shadow-xs text-xs transition-all cursor-pointer flex-1 sm:flex-none"
            >
              <span>Photos</span>
            </button>
          )}

          {activeClaim && activeClaim._id && (
            <Link to={`/donor/claims/${activeClaim._id}`} className="flex-1 sm:flex-none">
              <button
                type="button"
                className="w-full inline-flex items-center justify-center gap-1.5 bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold px-4 h-[42px] rounded-xl shadow-xs text-xs transition-all cursor-pointer"
              >
                <span>Track Claim</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </button>
            </Link>
          )}

          {listing.status === "available" && !isExpired && !activeClaim && (
            <button
              type="button"
              onClick={() => setCancelModal(true)}
              className="inline-flex items-center justify-center bg-white dark:bg-dark-card border border-[#A64D45]/30 text-[#A64D45] hover:bg-[#A64D45]/10 font-semibold px-4 h-[42px] rounded-xl shadow-xs text-xs transition-all cursor-pointer flex-1 sm:flex-none"
            >
              <span>Cancel Listing</span>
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
              {listing.price > 0 ? `₹${listing.price}` : "Free Donation"}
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
        </div>
      </div>

      {/* ── Action Modals ─────────────────────────────────────────────────── */}
      <ConfirmModal
        isOpen={cancelModal}
        onClose={() => setCancelModal(false)}
        onConfirm={handleCancel}
        title="Cancel Listing"
        message="Are you sure you want to cancel this listing? It will no longer be visible to NGOs."
        confirmLabel="Cancel Listing"
        variant="danger"
        loading={actioning}
      />

      <ConfirmModal
        isOpen={deleteModal}
        onClose={() => setDeleteModal(false)}
        onConfirm={handleDelete}
        title="Delete Listing"
        message="Permanently delete this listing? This cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        loading={actioning}
      />

      {/* Food Photos Modal Popup */}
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
