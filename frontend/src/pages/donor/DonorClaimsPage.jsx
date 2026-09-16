import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge, Badge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import {
  DocumentCheckIcon,
  BuildingOffice2Icon,
  UserIcon,
  MapPinIcon,
  ClockIcon,
  TruckIcon,
  ArrowRightIcon,
  PhoneIcon,
  CheckCircleIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function DonorClaimsPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const limit = 12;

  const fetchClaims = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await claimService.getAll({
        limit: 200,
        sort: "createdAt:desc",
      });
      setClaims(res.data.data || []);
      setPageError("");
    } catch {
      if (!silent) setPageError("Failed to load food claims.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClaims();
    const interval = setInterval(() => {
      fetchClaims(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [fetchClaims]);

  const handleTabChange = (key) => {
    setStatusFilter(key);
    setPage(1);
  };

  // Filter logic with search
  const filteredClaims = claims.filter((c) => {
    let matchesStatus = true;
    if (statusFilter === "pending") matchesStatus = ["pending", "confirmed"].includes(c.status) && !c.volunteerId;
    else if (statusFilter === "in_progress") matchesStatus = ["assigned", "picked_up"].includes(c.status) || (c.status === "confirmed" && Boolean(c.volunteerId));
    else if (statusFilter === "delivered") matchesStatus = c.status === "delivered";
    else if (statusFilter === "expired") {
      if (["delivered", "cancelled", "rejected", "ngo_rejected", "rejected_at_pickup"].includes(c.status)) matchesStatus = false;
      else matchesStatus = c.status === "expired" || (c.listingId?.expiresAt && new Date(c.listingId.expiresAt) <= new Date());
    }
    else if (statusFilter === "rejected") matchesStatus = ["rejected", "ngo_rejected", "rejected_at_pickup"].includes(c.status);
    else if (statusFilter === "cancelled") matchesStatus = c.status === "cancelled";

    if (!matchesStatus) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const title = (c.listingId?.title || "").toLowerCase();
    return title.includes(q);
  });

  const totalPages = Math.ceil(filteredClaims.length / limit) || 1;
  const paginatedClaims = filteredClaims.slice((page - 1) * limit, page * limit);

  const currentTabLabel = statusFilter === "pending" ? "Pending" :
    statusFilter === "in_progress" ? "In Progress" :
    statusFilter === "delivered" ? "Delivered" :
    statusFilter === "expired" ? "Expired" :
    statusFilter === "rejected" ? "Rejected" :
    statusFilter === "cancelled" ? "Cancelled" : "Claims";

  return (
    <div className="space-y-6 animate-fade-up">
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
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Food Claims & Details
          </h1>
        </div>
        <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {filteredClaims.length} {currentTabLabel}
        </span>
      </div>

      {/* Tabs & Search Bar Row */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#EEEAE3] dark:border-dark-border pb-3">
        <div className="flex items-center gap-2 overflow-x-auto flex-nowrap max-w-full [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "all", label: "All Claims" },
            { key: "pending", label: "Pending" },
            { key: "in_progress", label: "In Progress" },
            { key: "delivered", label: "Delivered" },
            { key: "expired", label: "Expired" },
            { key: "rejected", label: "Rejected" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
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
              onClick={() => { setSearchQuery(""); setPage(1); }}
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
          icon="📦"
          title="No claims found"
          description="When NGOs claim your food listings, their details and live volunteer route tracking will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginatedClaims.map((claim) => {
            const listing = claim.listingId || {};
            const ngo = claim.ngoId || {};
            const volunteer = claim.volunteerId || {};

            return (
              <div
                key={claim._id}
                className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group min-h-[260px] cursor-pointer"
              >
                {/* Card Header & Content */}
                <div className="p-4 sm:p-4.5 space-y-3">
                  {/* Top Row: Thumbnail + Title (left) & Status (right) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      {/* Food Thumbnail Box */}
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E5ECE7] dark:bg-dark-surface flex-shrink-0 flex items-center justify-center border border-[#C2D4C8] dark:border-dark-border">
                        {listing.images?.[0]?.url ? (
                          <img src={listing.images[0].url} alt={listing.title} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-2xl">
                            {listing.category === "produce" ? "🥦" : "🍱"}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pt-0.5">
                        <Link
                          to={`/donor/claims/${claim._id}`}
                          className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1 block hover:text-[#1E4631] transition-colors"
                        >
                          {listing.title || listing.foodName || "Food Item"}
                        </Link>
                      </div>
                    </div>

                    <div className="flex-shrink-0 pt-0.5">
                      <StatusBadge status={claim.status} />
                    </div>
                  </div>

                  {/* Timestamp / Expiry */}
                  <div className="pt-2.5 border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted">
                    {claim.status === "delivered" ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#667052]">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        Delivered: {format(new Date(claim.deliveredAt || claim.updatedAt || Date.now()), "dd MMM yyyy")}
                      </span>
                    ) : claim.status === "cancelled" ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        Cancelled: {format(new Date(claim.cancelledAt || claim.updatedAt || claim.createdAt), "dd MMM yyyy")}
                      </span>
                    ) : ["rejected", "ngo_rejected", "rejected_at_pickup"].includes(claim.status) ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        Rejected: {format(new Date(claim.rejectedAt || claim.pickupRejectionVerifiedAt || claim.updatedAt || claim.createdAt), "dd MMM yyyy")}
                      </span>
                    ) : claim.status === "expired" || (listing.expiresAt && new Date(listing.expiresAt) <= new Date()) ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        Expired: {format(new Date(listing.expiresAt || claim.updatedAt), "dd MMM yyyy")}
                      </span>
                    ) : listing.expiresAt ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                        <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span>
                          Expires {formatDistanceToNow(new Date(listing.expiresAt), { addSuffix: true })}
                        </span>
                      </span>
                    ) : <span />}
                    {(listing.createdAt || claim.createdAt) && (
                      <span className="text-[#756F67] dark:text-dark-muted font-normal">{format(new Date(listing.createdAt || claim.createdAt), "dd MMM")}</span>
                    )}
                  </div>

                  {/* NGO Shelter & Volunteer Info Panel */}
                  <div className="bg-[#FAF7F2] dark:bg-dark-surface p-3 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-[#1F2420] dark:text-dark-text">
                      <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                      <span className="truncate">{ngo.organizationName || ngo.name || "NGO Shelter"}</span>
                    </div>
                    {ngo.phone && (
                      <div className="flex items-center gap-2 text-[#756F67] dark:text-dark-muted font-mono">
                        <PhoneIcon className="w-3.5 h-3.5 text-[#173D29] flex-shrink-0" />
                        <span className="truncate">{ngo.phone}</span>
                      </div>
                    )}
                    {ngo.address?.city && (
                      <div className="flex items-center gap-2 text-[#756F67] dark:text-dark-muted">
                        <MapPinIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span className="truncate">{ngo.address.street ? `${ngo.address.street}, ` : ''}{ngo.address.city}</span>
                      </div>
                    )}
                  </div>

                  {/* Volunteer driver info (if assigned) */}
                  {volunteer.name && (
                    <div className="bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-xl p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-1.5">
                          <TruckIcon className="w-4 h-4 text-[#173D29]" />
                          {volunteer.name}
                        </span>
                        <span className="text-[10px] uppercase font-semibold text-[#667052]">
                          {claim.status === "delivered" ? "Delivered" : "En Route"}
                        </span>
                      </div>
                      {volunteer.phone && (
                        <p className="text-[#756F67] dark:text-dark-muted text-[11px] font-mono flex items-center gap-1">
                          <PhoneIcon className="w-3 h-3 text-[#173D29]" /> {volunteer.phone}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="p-3 bg-[#FAF7F2] dark:bg-dark-surface border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-end">
                  <Link to={`/donor/claims/${claim._id}`}>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D8] text-[#1F2420] text-xs font-semibold hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                    >
                      <span>Details</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67]" />
                    </button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      )}
    </div>
  );
}
