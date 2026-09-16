import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Pagination } from "@components/ui/Pagination.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import {
  TruckIcon,
  BuildingOffice2Icon,
  ClockIcon,
  XCircleIcon,
  CameraIcon,
  ArrowRightIcon,
  PhotoIcon,
  MagnifyingGlassIcon,
  PhoneIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";
import { formatAddress } from "@utils/distanceUtils.js";
import { RejectionDetailsModal } from "@components/common/RejectionDetailsModal.jsx";

// Custom status dot & text styling for Warm Cream + Terracotta Theme
const statusStyleMap = {
  delivered:             { dot: "bg-[#667052]", text: "text-[#667052] dark:text-emerald-400", label: "Delivered" },
  confirmed:             { dot: "bg-[#1E4631]", text: "text-[#1E4631] dark:text-amber-400", label: "In Progress" },
  assigned:              { dot: "bg-[#1E4631]", text: "text-[#1E4631] dark:text-amber-400", label: "In Progress" },
  picked_up:             { dot: "bg-[#1E4631]", text: "text-[#1E4631] dark:text-amber-400", label: "In Transit" },
  rejected_at_pickup:    { dot: "bg-[#A64D45]", text: "text-[#A64D45] dark:text-rose-400", label: "Rejected Pickup" },
  ngo_rejected:          { dot: "bg-[#A64D45]", text: "text-[#A64D45] dark:text-rose-400", label: "Rejected Delivery" },
  rejected:              { dot: "bg-[#A64D45]", text: "text-[#A64D45] dark:text-rose-400", label: "Rejected" },
  expired:               { dot: "bg-[#756F67]", text: "text-[#756F67] dark:text-dark-muted", label: "Expired" },
  cancelled:             { dot: "bg-[#756F67]", text: "text-[#756F67] dark:text-dark-muted", label: "Cancelled" },
  pending:               { dot: "bg-[#A98245]", text: "text-[#A98245] dark:text-amber-400", label: "Pending" },
};

export default function AdminDeliveriesPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [photosGalleryOpen, setPhotosGalleryOpen] = useState(false);
  const [rejectionModal, setRejectionModal] = useState({ open: false, claim: null });

  const [page, setPage] = useState(1);
  const limit = 12;

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      let statusQuery = statusFilter;
      if (statusFilter === "in_progress") {
        statusQuery = "confirmed,assigned,picked_up";
      } else if (statusFilter === "rejected_pickup") {
        statusQuery = "rejected_at_pickup";
      } else if (statusFilter === "rejected_delivery") {
        statusQuery = "ngo_rejected";
      } else if (statusFilter === "successful") {
        statusQuery = "delivered";
      } else if (statusFilter === "expired") {
        statusQuery = "expired";
      } else if (statusFilter === "cancelled") {
        statusQuery = "cancelled";
      }

      const res = await claimService.getAll({ page: 1, limit: 200, status: statusQuery, sort: "createdAt:desc" });
      const data = res.data.data || [];
      setClaims(data);
    } catch {
      setPageError("Failed to load delivery records.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  const openDetails = (claim) => {
    setSelectedClaim(claim);
    setDetailModalOpen(true);
  };

  const filteredClaims = claims.filter((claim) => {
    if (!search.trim()) return true;
    const foodTitle = claim.listingId?.title || "";
    return foodTitle.toLowerCase().includes(search.trim().toLowerCase());
  });

  const totalFiltered = filteredClaims.length;
  const totalPages = Math.ceil(totalFiltered / limit) || 1;
  const paginatedClaims = filteredClaims.slice((page - 1) * limit, page * limit);

  return (
    <div className="space-y-6 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Deliveries & Rescue Operations
          </h1>
        </div>
        <span className="text-xs font-medium text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {totalFiltered} {
            statusFilter === "in_progress" ? "In Progress" :
            statusFilter === "rejected_pickup" ? "Rejected Pickup" :
            statusFilter === "rejected_delivery" ? "Rejected Delivery" :
            statusFilter === "successful" ? "Successful Delivery" :
            statusFilter === "expired" ? "Expired" :
            statusFilter === "cancelled" ? "Cancelled" :
            "Total Deliveries"
          }
        </span>
      </div>

      {/* ── Filter Tabs ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 border-b border-[#E8E2D8] dark:border-dark-border overflow-x-auto flex-nowrap max-w-full pb-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {[
          { key: "", label: "All Deliveries" },
          { key: "in_progress", label: "In Progress" },
          { key: "rejected_pickup", label: "Rejected Pickup" },
          { key: "rejected_delivery", label: "Rejected Delivery" },
          { key: "successful", label: "Successful Delivery" },
          { key: "expired", label: "Expired" },
        ].map((tab) => {
          const isSelected = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
              className={clsx(
                "px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap transition-all cursor-pointer",
                isSelected
                  ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                  : "text-[#756F67] dark:text-dark-muted hover:bg-white dark:hover:bg-dark-card hover:text-[#1F2420] font-medium"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Search Bar by Food Name ────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] dark:text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by food name..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full h-[42px] pl-10 pr-3.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text placeholder-[#756F67] dark:placeholder-dark-muted focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20 transition-all"
          />
        </div>

        {(search || statusFilter) && (
          <button
            type="button"
            onClick={() => { setSearch(""); setStatusFilter(""); setPage(1); }}
            className="text-xs font-semibold text-[#1E4631] dark:text-dark-text hover:underline transition-colors cursor-pointer px-2 py-1"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* ── Delivery Grid ──────────────────────────────────────────────────── */}
      {loading ? (
        <PageLoader />
      ) : !filteredClaims.length ? (
        <EmptyState icon="🚚" title="No delivery records found" description="No claims match your search or selected filter criterion." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedClaims.map((claim) => {
              const listing = claim.listingId || {};
              const donor = listing.donorId || {};
              const ngo = claim.ngoId || {};
              const volunteer = claim.volunteerId || {};
              const st = statusStyleMap[claim.status] || { dot: "bg-gray-400", text: "text-[#756F67]", label: claim.status };

              return (
                <div
                  key={claim._id}
                  className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-[#173D29]/30 transition-all duration-200 p-5 flex flex-col justify-between min-h-[220px] group"
                >
                  {/* Top Content */}
                  <div className="space-y-3">
                    {/* ── CARD HEADER (NO CATEGORY & NO QUANTITY) ─────────── */}
                    <div className="flex items-start justify-between gap-3">
                      {/* Left: Food Thumbnail + Food Name */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#E5ECE7] dark:bg-dark-surface flex-shrink-0 flex items-center justify-center border border-[#C2D4C8] dark:border-dark-border">
                          {listing.images?.[0]?.url ? (
                            <img src={listing.images[0].url} alt={listing.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-xl">🍽️</span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1">
                            {listing.title || "Food Listing"}
                          </h3>
                        </div>
                      </div>

                      {/* Right: Refined Status Pill */}
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border flex-shrink-0">
                        <span className={clsx("w-2 h-2 rounded-full flex-shrink-0", st.dot)} />
                        <span className={st.text}>{st.label}</span>
                      </span>
                    </div>

                    {/* ── CARD DETAILS: Clean Structured Metadata Box ──────── */}
                    <div className="bg-[#FAF7F2] dark:bg-dark-surface/60 border border-[#EEEAE3] dark:border-dark-border/60 rounded-xl p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#40403D] dark:text-dark-text font-semibold flex items-center gap-1.5">
                          <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          Donor
                        </span>
                        <span className="text-[#756F67] dark:text-dark-muted font-medium truncate max-w-[60%] text-right">
                          {donor.organizationName || donor.name || "Donor"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#40403D] dark:text-dark-text font-semibold flex items-center gap-1.5">
                          <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          Recipient
                        </span>
                        <span className="text-[#756F67] dark:text-dark-muted font-medium truncate max-w-[60%] text-right">
                          {ngo.organizationName || ngo.name || "Recipient Shelter"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#40403D] dark:text-dark-text font-semibold flex items-center gap-1.5">
                          <TruckIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          Delivery Agent
                        </span>
                        <span className="text-[#756F67] dark:text-dark-muted font-medium truncate max-w-[60%] text-right">
                          {volunteer.name || "Awaiting Delivery Agent"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ── CARD FOOTER ──────────────────────────────────────── */}
                  <div className="mt-3 pt-3 border-t border-[#EEEAE3] dark:border-dark-border/60 space-y-2.5">
                    {/* Timestamp Line */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(claim.status) ? (
                        <div className="flex items-center gap-1.5 font-medium text-[#A64D45] dark:text-rose-400">
                          <ClockIcon className="w-3.5 h-3.5 text-[#A64D45] flex-shrink-0" />
                          <span>Rejected at: {format(new Date(claim.rejectedAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                        </div>
                      ) : claim.status === "cancelled" ? (
                        <div className="flex items-center gap-1.5 font-medium text-[#756F67] dark:text-dark-muted">
                          <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          <span>Cancelled at: {format(new Date(claim.cancelledAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                        </div>
                      ) : claim.status === "delivered" ? (
                        <div className="flex items-center gap-1.5 font-medium text-[#667052] dark:text-emerald-400">
                          <ClockIcon className="w-3.5 h-3.5 text-[#667052] flex-shrink-0" />
                          <span>Delivered at: {format(new Date(claim.deliveredAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                        </div>
                      ) : claim.status === "expired" || (listing.expiresAt && new Date(listing.expiresAt) <= new Date()) ? (
                        <div className="flex items-center gap-1.5 font-medium text-[#756F67] dark:text-dark-muted">
                          <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          <span>Expired at: {format(new Date(listing.expiresAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-medium text-[#A98245] dark:text-amber-400">
                          <ClockIcon className="w-3.5 h-3.5 text-[#A98245] flex-shrink-0" />
                          <span>Claimed {formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}</span>
                        </div>
                      )}
                    </div>

                    {/* View Details Button — Right aligned compact button */}
                    <div className="flex justify-end pt-0.5">
                      <Link
                        to={`/admin/deliveries/${claim._id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer group-hover:border-[#173D29]/30 shadow-xs"
                      >
                        <span>View Details</span>
                        <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67] group-hover:text-[#1E4631] transition-colors" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} hasNext={page < totalPages} hasPrev={page > 1} />
          )}
        </>
      )}

      {/* ── Full Details Modal ──────────────────────────────────────────────── */}
      {selectedClaim && (() => {
        const c = selectedClaim;
        const l = c.listingId || {};
        const foodPrice = (typeof l.price === "number" && l.price > 0)
          ? l.price
          : (c.paymentDetails?.totalAmount || 0);
        const foodQty = Number(l.quantity) || 0;
        const foodUnitPrice = foodQty > 0 ? Math.round(foodPrice / foodQty) : foodPrice;
        const foodUnitLabel = l.quantityUnit
          ? l.quantityUnit.replace(/portions/i, "portion").replace(/pieces/i, "piece").replace(/boxes/i, "box").replace(/bags/i, "bag").replace(/litres/i, "litre")
          : "unit";
        const d = l.donorId || {};
        const n = c.ngoId || {};
        const v = c.volunteerId || {};
        const stipendAmount = c.stipendAmount || (20 + Math.round((c.distanceKm || c.estimatedDistanceKm || 4) * 2.5));
        const isRejected = ["rejected_at_pickup", "ngo_rejected", "rejected"].includes(c.status);
        const st = statusStyleMap[c.status] || { dot: "bg-gray-400", text: "text-[#69706B]", label: c.status };

        // Collect all photos from listing, pickup inspection, and delivery proof
        const allPhotos = [];
        if (l.images && Array.isArray(l.images)) {
          l.images.forEach((img, idx) => {
            const url = typeof img === "string" ? img : img?.url;
            if (url) allPhotos.push({ url, label: `Listing Photo #${idx + 1}` });
          });
        }
        const pickupPhoto = c.pickupInspectionImage?.url || c.pickupInspectionImage || c.inspectionImage?.url || c.inspectionImage;
        if (pickupPhoto && typeof pickupPhoto === "string") {
          allPhotos.push({ url: pickupPhoto, label: "Pickup Inspection Photo" });
        }
        const deliveryPhoto = c.deliveryProofImage?.url || c.deliveryProofImage || c.proofImage?.url || c.proofImage;
        if (deliveryPhoto && typeof deliveryPhoto === "string") {
          allPhotos.push({ url: deliveryPhoto, label: "Delivery Proof Photo" });
        }

        return (
          <>
            <Modal
              isOpen={detailModalOpen}
              onClose={() => setDetailModalOpen(false)}
              title="Delivery Operation Details"
              size="lg"
            >
              <div className="space-y-5 text-xs sm:text-sm max-h-[75vh] overflow-y-auto pr-1">
                {/* Header Overview Card */}
                <div className="bg-[#FAF7F2] dark:bg-dark-surface p-4.5 rounded-2xl border border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text leading-tight">
                          {l.title || l.foodName || "Food Listing"}
                        </h3>

                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-white dark:bg-dark-card border border-[#E8E2D8]">
                          <span className={clsx("w-2 h-2 rounded-full flex-shrink-0", st.dot)} />
                          <span className={st.text}>{st.label}</span>
                        </span>
                      </div>

                      {allPhotos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPhotosGalleryOpen(true)}
                          className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border font-semibold text-xs text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] px-3.5 py-1.5 rounded-xl transition-all cursor-pointer shadow-xs"
                        >
                          Photos ({allPhotos.length})
                        </button>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-3 text-xs text-[#756F67] dark:text-dark-muted flex-wrap pt-1">
                      <span className="font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card px-2.5 py-0.5 rounded-lg border border-[#E8E2D8]">
                        Food Price: {foodPrice > 0 ? (
                          foodQty > 1 ? (
                            <>
                              ₹{foodPrice}{" "}
                              <span className="text-[#756F67] dark:text-dark-muted font-normal text-[11px]">
                                (₹{foodUnitPrice} / {foodUnitLabel})
                              </span>
                            </>
                          ) : (
                            `₹${foodPrice}`
                          )
                        ) : (
                          "Free"
                        )}
                      </span>
                      {l.quantity && (
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card px-2.5 py-0.5 rounded-lg border border-[#E8E2D8]">
                          Quantity: {l.quantity} {l.quantityUnit}
                        </span>
                      )}
                      {l.category && (
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card px-2.5 py-0.5 rounded-lg border border-[#E8E2D8] capitalize">
                          Category: {l.category.replace(/_/g, " ")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rescue Parties Section */}
                <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-4.5 space-y-4 shadow-xs">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted border-b border-[#EEEAE3] dark:border-dark-border pb-2">
                    Parties Involved
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs divide-y md:divide-y-0 md:divide-x divide-[#EEEAE3] dark:divide-dark-border">
                    {/* Donor */}
                    <div className="space-y-1 md:pr-2">
                      <span className="font-semibold text-[#756F67] dark:text-dark-text flex items-center gap-1.5">
                        <BuildingOffice2Icon className="w-4 h-4 text-[#756F67]" />
                        Donor
                      </span>
                      <p className="font-semibold text-[#1F2420] dark:text-dark-text">{d.organizationName || d.name || "Donor"}</p>
                      {d.phone && <p className="text-[#756F67] dark:text-dark-muted flex items-center gap-1"><PhoneIcon className="w-3.5 h-3.5 text-[#173D29]" /> {d.phone}</p>}
                      <p className="text-[#756F67] dark:text-dark-muted text-xs pt-1">
                        <strong className="text-[#1F2420]">Pickup:</strong> {formatAddress(l.pickupAddress) || formatAddress(d.address) || "Pickup Address"}
                      </p>
                    </div>

                    {/* Recipient Shelter */}
                    <div className="space-y-1 pt-3 md:pt-0 md:px-2">
                      <span className="font-semibold text-[#756F67] dark:text-dark-text flex items-center gap-1.5">
                        <BuildingOffice2Icon className="w-4 h-4 text-[#756F67]" />
                        Recipient Shelter
                      </span>
                      <p className="font-semibold text-[#1F2420] dark:text-dark-text">{n.organizationName || n.name || "Recipient Shelter"}</p>
                      {n.phone && <p className="text-[#756F67] dark:text-dark-muted flex items-center gap-1"><PhoneIcon className="w-3.5 h-3.5 text-[#173D29]" /> {n.phone}</p>}
                      <p className="text-[#756F67] dark:text-dark-muted text-xs pt-1">
                        <strong className="text-[#1F2420]">Drop-off:</strong> {formatAddress(n.address) || "Recipient Shelter Address"}
                      </p>
                    </div>

                    {/* Delivery Agent */}
                    <div className="space-y-1 pt-3 md:pt-0 md:pl-2">
                      <span className="font-semibold text-[#756F67] dark:text-dark-text flex items-center gap-1.5">
                        <TruckIcon className="w-4 h-4 text-[#756F67]" />
                        Delivery Agent
                      </span>
                      {v.name ? (
                        <>
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text">{v.name}</p>
                          {v.phone && <p className="text-[#756F67] dark:text-dark-muted flex items-center gap-1"><PhoneIcon className="w-3.5 h-3.5 text-[#173D29]" /> {v.phone}</p>}
                          <p className="text-[#756F67] dark:text-dark-muted text-xs pt-1">
                            <strong className="text-[#1F2420]">Stipend:</strong> ₹{stipendAmount.toLocaleString()}
                          </p>
                        </>
                      ) : (
                        <p className="text-[#756F67] dark:text-dark-muted italic">Awaiting Delivery Agent</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Timeline & Operational Logs */}
                <div className="bg-[#FAF7F2] dark:bg-dark-surface rounded-2xl border border-[#EEEAE3] dark:border-dark-border p-4.5 space-y-3 text-xs">
                  <h4 className="font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted text-[11px] border-b border-[#EEEAE3] dark:border-dark-border pb-2">
                    Timeline & Operational Logs
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <div>
                      <span className="text-[#756F67] dark:text-dark-muted block text-xs">Scheduled Expiry</span>
                      <span className="font-semibold text-[#1F2420] dark:text-dark-text">
                        {l.expiresAt ? format(new Date(l.expiresAt), "dd MMM yyyy, hh:mm a") : "N/A"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[#69706B] dark:text-dark-muted block">Claimed On</span>
                      <span className="font-semibold text-[#171A18] dark:text-dark-text">
                        {c.createdAt ? format(new Date(c.createdAt), "dd MMM yyyy, hh:mm a") : "N/A"}
                      </span>
                    </div>

                    {/* Pickup Status / Time */}
                    {c.status === "rejected_at_pickup" ? (
                      <div>
                        <span className="text-[#69706B] dark:text-dark-muted block">Rejected at Pickup</span>
                        <span className="font-semibold text-[#171A18] dark:text-dark-text">
                          {format(new Date(c.pickupRejectionVerifiedAt || c.rejectedAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")}
                        </span>
                      </div>
                    ) : (c.pickedUpAt || ["picked_up", "delivered", "ngo_rejected"].includes(c.status)) ? (
                      <div>
                        <span className="text-[#69706B] dark:text-dark-muted block">Pickup Time</span>
                        <span className="font-semibold text-[#171A18] dark:text-dark-text">
                          {format(new Date(c.pickedUpAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")}
                        </span>
                      </div>
                    ) : null}

                    {/* Final Outcome */}
                    {c.status !== "rejected_at_pickup" && (
                      <div>
                        <span className="text-[#69706B] dark:text-dark-muted block">
                          {c.status === "delivered"
                            ? "Delivery Time"
                            : c.status === "ngo_rejected" || c.status === "rejected"
                            ? "Rejected at Delivery"
                            : c.status === "cancelled"
                            ? "Cancelled On"
                            : c.status === "expired"
                            ? "Expired On"
                            : "Delivery Time"}
                        </span>
                        <span className="font-semibold text-[#171A18] dark:text-dark-text">
                          {c.status === "delivered" ? (
                            format(new Date(c.deliveredAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")
                          ) : c.status === "ngo_rejected" || c.status === "rejected" ? (
                            format(new Date(c.ngoInspectedAt || c.rejectedAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")
                          ) : c.status === "cancelled" ? (
                            format(new Date(c.cancelledAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")
                          ) : c.status === "expired" ? (
                            format(new Date(l.expiresAt || c.updatedAt || c.createdAt), "dd MMM yyyy, hh:mm a")
                          ) : (
                            "In Progress"
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rejection Audit Box (If Rejected) */}
                {isRejected && (
                  <div className="bg-[#FFF5F5] dark:bg-rose-950/20 border border-[#F5C6C6] dark:border-rose-800/40 rounded-2xl p-4 space-y-3">
                    <h4 className="font-bold text-[#B85C5C] dark:text-rose-300 text-xs uppercase tracking-wider flex items-center gap-2">
                      <XCircleIcon className="w-4 h-4 text-[#B85C5C]" />
                      Rejection Audit Details
                    </h4>
                    <div className="space-y-2 text-xs text-[#171A18] dark:text-dark-text">
                      <p>
                        <strong className="text-[#171A18]">Rejection Stage: </strong>
                        {c.status === "rejected_at_pickup" ? "Pickup Inspection (at Donor Location)" : "Delivery Inspection (at Recipient Location)"}
                      </p>
                      <p>
                        <strong className="text-[#171A18]">Rejected By: </strong>
                        {c.status === "rejected_at_pickup" ? "Delivery Agent" : "Recipient Shelter"}
                      </p>
                      <p>
                        <strong className="text-[#171A18]">Rejection Reason: </strong>
                        <span className="font-semibold underline text-[#B85C5C]">
                          {(c.pickupRejectionReason || c.ngoRejectionReason || "Food Quality Issue").replace(/_/g, " ")}
                        </span>
                      </p>
                      {(c.pickupRejectionComments || c.ngoRejectionComments) && (
                        <p>
                          <strong className="text-[#171A18]">Comments: </strong>
                          <span className="italic text-[#69706B]">"{c.pickupRejectionComments || c.ngoRejectionComments}"</span>
                        </p>
                      )}
                      {/* Photo Proof */}
                      {c.pickupRejectionPhoto?.url && (
                        <div className="pt-2">
                          <p className="font-bold mb-1 flex items-center gap-1 text-[#171A18]">
                            <CameraIcon className="w-4 h-4 text-[#69706B]" /> Photo Proof Uploaded by Volunteer:
                          </p>
                          <a
                            href={c.pickupRejectionPhoto.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block border border-[#E7E5DF] rounded-xl overflow-hidden max-w-xs hover:opacity-90 transition-opacity"
                          >
                            <img src={c.pickupRejectionPhoto.url} alt="Rejection Proof" className="w-full max-h-48 object-cover" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </Modal>

            {/* Photos Modal Popup Gallery */}
            <Modal
              isOpen={photosGalleryOpen}
              onClose={() => setPhotosGalleryOpen(false)}
              title={null}
              size="lg"
            >
              <div className="space-y-4 p-2">
                <div className="flex items-center justify-between border-b border-[#E7E5DF] dark:border-dark-border pb-3">
                  <h3 className="font-bold text-base text-[#171A18] dark:text-dark-text flex items-center gap-2">
                    <PhotoIcon className="w-5 h-5 text-[#176B4D]" />
                    Operation Food & Delivery Photos
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[65vh] overflow-y-auto pr-1">
                  {allPhotos.map((photo, idx) => (
                    <div key={idx} className="bg-[#FCFCFA] dark:bg-dark-surface rounded-xl overflow-hidden border border-[#E7E5DF] dark:border-dark-border space-y-2 p-2">
                      <img src={photo.url} alt={photo.label} className="w-full h-48 object-cover rounded-lg" />
                      <span className="text-xs font-semibold text-[#171A18] dark:text-dark-text block text-center">
                        {photo.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Modal>

            <RejectionDetailsModal
              isOpen={rejectionModal.open}
              onClose={() => setRejectionModal({ open: false, claim: null })}
              claim={rejectionModal.claim}
            />
          </>
        );
      })()}
    </div>
  );
}
