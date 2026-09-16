import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge, Badge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import {
  DocumentCheckIcon,
  BuildingOffice2Icon,
  PhoneIcon,
  MapPinIcon,
  ClockIcon,
  TruckIcon,
  ArrowRightIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function NgoClaimsPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cancelModal, setCancelModal] = useState({ open: false, id: null });
  const [cancelling, setCancelling] = useState(false);
  const [page, setPage] = useState(1);
  const limit = 12;

  const fetchClaims = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      let statusQuery = statusFilter;
      if (statusFilter === "pending") {
        statusQuery = "pending,confirmed,claimed";
      } else if (statusFilter === "in_progress") {
        statusQuery = "assigned,picked_up";
      } else if (statusFilter === "rejected") {
        statusQuery = "rejected_at_pickup,ngo_rejected,rejected";
      } else if (statusFilter === "cancelled") {
        statusQuery = "cancelled";
      }
      const res = await claimService.getAll({ page: 1, limit: 200, status: statusQuery, sort: "createdAt:desc" });
      let data = res.data.data || [];
      if (statusFilter === "pending") {
        data = data.filter((c) => !c.volunteerId || !c.volunteerId._id);
      }
      setClaims(data);
    } catch {
      if (!silent) setPageError("Failed to load claims.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchClaims();
    // Poll silently every 8s — list data doesn't need sub-second freshness
    const interval = setInterval(() => fetchClaims(true), 8000);
    return () => clearInterval(interval);
  }, [fetchClaims]);

  const handleCancel = async () => {
    setCancelling(true);
    setPageError("");
    try {
      await claimService.cancel(cancelModal.id, "Cancelled by NGO");
      setCancelModal({ open: false, id: null });
      fetchClaims();
    } catch (err) {
      setPageError(err.response?.data?.message || "Cancel failed.");
    } finally {
      setCancelling(false);
    }
  };

  const filteredClaims = claims.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const listingTitle = (c.listingId?.title || "").toLowerCase();
    return listingTitle.includes(q);
  });

  const totalFiltered = filteredClaims.length;
  const totalPages = Math.ceil(totalFiltered / limit) || 1;
  const paginatedClaims = filteredClaims.slice((page - 1) * limit, page * limit);

  const currentTabLabel = statusFilter === "pending" ? "Pending" :
    statusFilter === "in_progress" ? "In Progress" :
    statusFilter === "delivered" ? "Delivered" :
    statusFilter === "expired" ? "Expired" :
    statusFilter === "rejected" ? "Rejected" :
    statusFilter === "cancelled" ? "Cancelled" : "Claims";

  if (!claims.length && pageError && !loading) {
    return (
      <PageErrorState
        title={pageError}
        onRetry={() => {
          setPageError("");
          setLoading(true);
          fetchClaims();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Food Claims & Details
          </h1>
        </div>
        <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {totalFiltered} {currentTabLabel}
        </span>
      </div>

      {/* Tabs & Search Bar Row */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#EEEAE3] dark:border-dark-border pb-3">
        <div className="flex items-center gap-2 overflow-x-auto flex-nowrap max-w-full [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "", label: "All Claims" },
            { key: "pending", label: "Pending" },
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
        <div className="relative w-full sm:w-auto sm:min-w-[280px]">
          <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search claims by title..."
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

      {loading ? (
        <PageLoader />
      ) : !filteredClaims.length ? (
        <EmptyState
          icon="📋"
          title="No claims found"
          description={
            searchQuery
              ? `No claims found matching search "${searchQuery}".`
              : "There are no food claims under the selected filter."
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {paginatedClaims.map((claim) => {
              const listing = claim.listingId || {};
              const donor = listing.donorId || {};
              const volunteer = claim.volunteerId || {};

              return (
                <div
                  key={claim._id}
                  className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between overflow-hidden group h-full cursor-pointer"
                >
                  {/* Card Header & Content */}
                  <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-3.5">
                      {/* Top Row: Thumbnail + Category/Title/Status */}
                      <div className="flex items-start gap-3.5">
                        {/* Food Thumbnail Box */}
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#FAF7F2] dark:bg-dark-surface flex-shrink-0 flex items-center justify-center border border-[#E8E2D8] dark:border-dark-border">
                          {listing.images?.[0]?.url ? (
                            <img src={listing.images[0].url} alt={listing.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-2xl">
                              {listing.category === "produce" ? "🥦" : "🍱"}
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1 flex-wrap mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#756F67] dark:text-dark-muted">
                              {listing.category?.replace(/_/g, " ") || "Food Item"}
                            </span>
                            <StatusBadge status={claim.status} />
                          </div>
                          <Link
                            to={`/ngo/claims/${claim._id}`}
                            className="font-serif text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1 block hover:text-[#1E4631] transition-colors"
                          >
                            {listing.title || listing.foodName || "Food Item"}
                          </Link>
                        </div>
                      </div>

                      {/* Timestamp / Expiry */}
                      <div className="pt-2 border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted">
                        {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(claim.status) ? (
                          <span className="flex items-center gap-1.5 font-medium text-[#A64D45]">
                            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            Rejected at: {format(new Date(claim.rejectedAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}
                          </span>
                        ) : claim.status === "cancelled" ? (
                          <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            Cancelled at: {format(new Date(claim.cancelledAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}
                          </span>
                        ) : claim.status === "delivered" ? (
                          <span className="flex items-center gap-1.5 font-medium text-[#667052]">
                            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            Delivered at: {format(new Date(claim.deliveredAt || claim.updatedAt || Date.now()), "dd MMM yyyy, hh:mm a")}
                          </span>
                        ) : claim.status === "expired" || (listing.expiresAt && new Date(listing.expiresAt) <= new Date()) ? (
                          <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            Expired at: {format(new Date(listing.expiresAt || claim.updatedAt), "dd MMM yyyy, hh:mm a")}
                          </span>
                        ) : listing.expiresAt ? (
                          <span className="flex items-center gap-1.5 font-medium text-[#756F67] dark:text-dark-muted">
                            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>
                              Expires {formatDistanceToNow(new Date(listing.expiresAt), { addSuffix: true })}
                            </span>
                          </span>
                        ) : <span />}
                        {(listing.createdAt || claim.createdAt) && (
                          <span className="text-[#756F67] dark:text-dark-muted font-mono">{format(new Date(listing.createdAt || claim.createdAt), "dd MMM")}</span>
                        )}
                      </div>
                    </div>

                    {/* Donor Info Panel (Visually secondary) */}
                    <div className="bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-xl border border-[#E8E2D8] dark:border-dark-border text-xs space-y-1 mt-3">
                      <div className="flex items-center gap-2 font-semibold text-[#1F2420] dark:text-dark-text">
                        <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span className="truncate">{donor.organizationName || donor.name || "Food Donor"}</span>
                      </div>
                      {donor.phone && (
                        <div className="flex items-center gap-2 text-[#756F67] dark:text-dark-muted font-mono text-[11px]">
                          <PhoneIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          <span className="truncate">{donor.phone}</span>
                        </div>
                      )}
                      {listing.pickupAddress?.city && (
                        <div className="flex items-center gap-2 text-[#756F67] dark:text-dark-muted text-[11px]">
                          <MapPinIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          <span className="truncate">{listing.pickupAddress.street ? `${listing.pickupAddress.street}, ` : ''}{listing.pickupAddress.city}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="px-5 py-3 bg-[#FAF7F2] dark:bg-dark-surface border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-end gap-2">
                    <Link to={`/ngo/claims/${claim._id}`}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:text-[#1E4631] hover:border-[#C2D4C8] transition-all shadow-xs cursor-pointer"
                      >
                        <span>Details</span>
                        <ArrowRightIcon className="w-3.5 h-3.5" />
                      </button>
                    </Link>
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

      <ConfirmModal
        isOpen={cancelModal.open}
        onClose={() => setCancelModal({ open: false, id: null })}
        onConfirm={handleCancel}
        title="Cancel Claim"
        message="Are you sure you want to cancel this claim? The listing will become available again."
        confirmLabel="Cancel Claim"
        variant="danger"
        loading={cancelling}
      />
    </div>
  );
}
