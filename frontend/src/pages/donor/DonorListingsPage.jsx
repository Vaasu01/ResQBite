import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { listingService } from "@services/listingService.js";
import { claimService } from "@services/claimService.js";
import { Button } from "@components/ui/Button.jsx";
import { Select } from "@components/ui/Select.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { ConfirmModal, Modal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { Textarea } from "@components/ui/Textarea.jsx";
import { usePagination } from "@hooks/usePagination.js";
import {
  PlusCircleIcon,
  PencilIcon,
  TrashIcon,
  CheckCircleIcon,
  XCircleIcon,
  EyeIcon,
  ClockIcon,
  UserGroupIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function DonorListingsPage() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Inline claim management per listing
  const [expandedClaims, setExpandedClaims] = useState({}); // { listingId: [claims] }
  const [loadingClaims, setLoadingClaims] = useState({});

  // Modals
  const [deleteModal, setDeleteModal] = useState({ open: false, id: null });
  const [cancelModal, setCancelModal] = useState({ open: false, id: null });
  const [actionModal, setActionModal] = useState({ open: false, type: "", claimId: null, listingId: null });
  const [donorNote, setDonorNote] = useState("");
  const [actioning, setActioning] = useState(false);
  const fetchingRef = useRef(false); // prevent concurrent fetchListings calls

  const fetchListings = useCallback(async (silent = false) => {
    if (fetchingRef.current) return; // already fetching — skip
    fetchingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const [resListings, resClaims] = await Promise.all([
        listingService.getMyListings({ limit: 200, sort: "createdAt:desc" }),
        claimService.getAll({ limit: 200 }).catch(() => ({ data: { data: [] } }))
      ]);

      const rawListings = resListings.data.data || [];
      const claims = resClaims.data?.data || [];

      // Compute effective status and claim history for each listing
      const enriched = rawListings.map((l) => {
        const claim = claims.find((c) => (c.listingId?._id || c.listingId)?.toString() === l._id.toString());
        const claimStatus = claim?.status;
        const isExpired = l.status === "expired" || (l.expiresAt && new Date(l.expiresAt) <= new Date());

        const isClaimCancelled = claimStatus === "cancelled";
        const isClaimActive = Boolean(claim) && !["cancelled", "rejected", "ngo_rejected"].includes(claimStatus);
        const hasClaim = isClaimActive || ["claimed", "assigned", "picked_up", "delivered"].includes(l.status);

        let effectiveStatus = "available";
        if (l.status === "cancelled") {
          effectiveStatus = "cancelled";
        } else if (l.status === "delivered" || claimStatus === "delivered") {
          effectiveStatus = "delivered";
        } else if (claimStatus === "picked_up") {
          effectiveStatus = "picked_up";
        } else if (claimStatus === "rejected_at_pickup") {
          effectiveStatus = "rejected_at_pickup";
        } else if (["ngo_rejected", "rejected"].includes(claimStatus)) {
          effectiveStatus = "ngo_rejected";
        } else if (isClaimActive || (["pending", "confirmed", "assigned", "claimed"].includes(claimStatus) && !isClaimCancelled) || l.status === "claimed") {
          effectiveStatus = "claimed";
        } else if (isExpired || l.status === "expired" || claimStatus === "expired") {
          effectiveStatus = "expired";
        } else {
          effectiveStatus = "available";
        }

        return {
          ...l,
          hasClaim,
          isClaimCancelled,
          claimStatus,
          claimObj: claim,
          effectiveStatus,
        };
      });

      setListings(enriched);
    } catch {
      if (!silent) setPageError("Failed to load listings.");
    } finally {
      fetchingRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchListings();
    const interval = setInterval(() => {
      fetchListings(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [fetchListings]);

  // Toggle inline claims panel for a listing
  const toggleClaims = async (listingId) => {
    if (expandedClaims[listingId]) {
      setExpandedClaims((prev) => { const n = { ...prev }; delete n[listingId]; return n; });
      return;
    }
    setLoadingClaims((prev) => ({ ...prev, [listingId]: true }));
    try {
      const res = await claimService.getAll({ limit: 50 });
      const allClaims = res.data.data || [];
      const forListing = allClaims.filter((c) => {
        const claimListingId = c.listingId?._id || c.listingId;
        return claimListingId?.toString() === listingId;
      });
      setExpandedClaims((prev) => ({ ...prev, [listingId]: forListing }));
    } catch {
      setPageError("Failed to load claims.");
    } finally {
      setLoadingClaims((prev) => ({ ...prev, [listingId]: false }));
    }
  };

  const handleDelete = async () => {
    setActioning(true);
    setPageError("");
    try {
      await listingService.delete(deleteModal.id);
      setDeleteModal({ open: false, id: null });
      fetchListings();
    } catch (err) {
      setPageError(err.response?.data?.message || "Delete failed.");
    } finally {
      setActioning(false);
    }
  };

  const handleCancel = async () => {
    setActioning(true);
    setPageError("");
    try {
      await listingService.updateStatus(cancelModal.id, "cancelled");
      setCancelModal({ open: false, id: null });
      fetchListings();
    } catch (err) {
      setPageError(err.response?.data?.message || "Cancel failed.");
    } finally {
      setActioning(false);
    }
  };

  const handleClaimAction = async () => {
    setActioning(true);
    setPageError("");
    try {
      if (actionModal.type === "confirm") {
        await claimService.confirm(actionModal.claimId, donorNote);
      } else {
        await claimService.reject(actionModal.claimId, donorNote);
      }
      setActionModal({ open: false, type: "", claimId: null, listingId: null });
      setDonorNote("");
      // Refresh claims for that listing
      setExpandedClaims((prev) => { const n = { ...prev }; delete n[actionModal.listingId]; return n; });
      fetchListings();
    } catch (err) {
      setPageError(err.response?.data?.message || "Action failed.");
    } finally {
      setActioning(false);
    }
  };

  const [page, setPage] = useState(1);
  const limit = 12;

  const currentTabLabel = statusFilter === "available" ? "Available Listings" :
    statusFilter === "claimed" ? "Claimed Listings" :
    statusFilter === "unclaimed" ? "Unclaimed Listings" : "Listings";

  const filteredListings = listings.filter((l) => {
    // 1. Completely exclude cancelled listings from My Listings
    if (l.status === "cancelled" || l.effectiveStatus === "cancelled") {
      return false;
    }

    if (statusFilter === "available") {
      if (l.hasClaim || l.effectiveStatus !== "available") return false;
    } else if (statusFilter === "claimed") {
      if (!l.hasClaim) return false;
    } else if (statusFilter === "unclaimed") {
      if (l.hasClaim) return false;
      if (!["expired"].includes(l.effectiveStatus)) return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const title = (l.title || "").toLowerCase();
    return title.includes(q);
  });

  const totalFiltered = filteredListings.length;
  const totalPages = Math.ceil(totalFiltered / limit) || 1;
  const paginatedListings = filteredListings.slice((page - 1) * limit, page * limit);

  if (!listings.length && pageError && !loading) {
    return (
      <PageErrorState
        title={pageError}
        onRetry={() => {
          setPageError("");
          setLoading(true);
          fetchListings(false);
        }}
      />
    );
  }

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            My Food Listings
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Manage your surplus food listings, monitor active claims, and post new surplus meals.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
            {totalFiltered} {currentTabLabel}
          </span>
          <Link to="/donor/listings/new">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
            >
              <PlusCircleIcon className="w-4 h-4" />
              Post New Listing
            </button>
          </Link>
        </div>
      </div>

      {/* Tabs & Search Bar Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#EEEAE3] dark:border-dark-border pb-3">
        <div className="flex items-center gap-2 overflow-x-auto flex-nowrap max-w-full pb-1 sm:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "", label: "All Listings" },
            { key: "available", label: "Available" },
            { key: "claimed", label: "Claimed" },
            { key: "unclaimed", label: "Unclaimed" },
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
            placeholder="Search listings by title..."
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
      ) : !filteredListings.length ? (
        <EmptyState
          icon="🍱"
          title="No food listings found"
          description={
            searchQuery
              ? `No listings found matching search "${searchQuery}".`
              : statusFilter
              ? `No listings found matching filter "${statusFilter.replace("_", " ")}".`
              : "Start rescuing food by creating your first food listing."
          }
          action={
            <Link to="/donor/listings/new">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
              >
                <PlusCircleIcon className="w-4 h-4" />
                Post New Listing
              </button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedListings.map((l) => {
              const hoursLeft = l.expiresAt
                ? (new Date(l.expiresAt) - Date.now()) / 3600000
                : null;
              const listingClaims = expandedClaims[l._id];

              return (
                <div
                  key={l._id}
                  className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group cursor-pointer"
                >
                  {/* Card Header & Content */}
                  <div className="p-4 sm:p-4.5 space-y-3">
                    {/* Top Row: Thumbnail + Title (left) & Status (right) */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5 flex-1 min-w-0">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E5ECE7] dark:bg-dark-surface flex-shrink-0 flex items-center justify-center border border-[#C2D4C8] dark:border-dark-border">
                          {l.images?.[0]?.url ? (
                            <img src={l.images[0].url} alt={l.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-2xl">
                              {l.category === "cooked_meal" ? "🍱" :
                               l.category === "bakery" ? "🥐" :
                               l.category === "produce" ? "🥦" : "🍽️"}
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 pt-0.5">
                          <Link
                            to={`/donor/listings/${l._id}`}
                            className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1 block hover:text-[#1E4631] transition-colors"
                          >
                            {l.title}
                          </Link>
                        </div>
                      </div>

                      <div className="flex-shrink-0 pt-0.5">
                        <StatusBadge status={l.effectiveStatus} />
                      </div>
                    </div>

                    {/* Expiry / Delivery / Rejection timestamp */}
                    <div className="pt-2.5 border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted">
                      {l.effectiveStatus === "delivered" ? (
                        <span className="flex items-center gap-1.5 font-medium text-[#667052]">
                          <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          Delivered: {format(new Date(l.deliveredAt || l.updatedAt || Date.now()), "dd MMM yyyy")}
                        </span>
                      ) : ["rejected_at_pickup", "ngo_rejected", "rejected"].includes(l.effectiveStatus) || l.effectiveStatus === "expired" || (hoursLeft !== null && hoursLeft <= 0) ? (
                        <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                          <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          Expired: {format(new Date(l.expiresAt || l.rejectedAt || l.updatedAt || Date.now()), "dd MMM yyyy")}
                        </span>
                      ) : l.expiresAt ? (
                        <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
                          <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                          <span>
                            Expires {formatDistanceToNow(new Date(l.expiresAt), { addSuffix: true })}
                          </span>
                        </span>
                      ) : <span />}
                      <span className="text-[#756F67] dark:text-dark-muted font-normal">{format(new Date(l.createdAt), "dd MMM")}</span>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-3 bg-[#FAF7F2] dark:bg-dark-surface border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <Link to={`/donor/listings/${l._id}`} className="flex-1 sm:flex-none">
                        <button
                          type="button"
                          className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D8] text-[#1F2420] text-xs font-semibold hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                        >
                          <EyeIcon className="w-3.5 h-3.5 text-[#756F67]" />
                          View
                        </button>
                      </Link>
                    </div>

                    <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
                      {l.status === "available" && l.effectiveStatus === "available" && !l.hasClaim && (!l.expiresAt || new Date(l.expiresAt) > new Date()) && (
                        <button
                          type="button"
                          onClick={() => setCancelModal({ open: true, id: l._id })}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#A64D45]/40 text-[#A64D45] text-xs font-semibold hover:bg-[#A64D45] hover:text-white transition-all cursor-pointer shadow-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline claims panel */}
                  {listingClaims && (
                    <div className="border-t border-[#EEEAE3] dark:border-dark-border bg-[#FAF7F2] dark:bg-dark-surface p-4 space-y-2">
                      <p className="text-[11px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider mb-2">
                        Active Claims ({listingClaims.length})
                      </p>
                      {listingClaims.length === 0 && (
                        <p className="text-xs text-[#756F67] dark:text-dark-muted">No claims for this listing.</p>
                      )}
                      {listingClaims.map((claim) => (
                        <div
                          key={claim._id}
                          className="bg-white dark:bg-dark-card rounded-xl border border-[#E8E2D8] dark:border-dark-border p-3 flex items-center justify-between gap-3 flex-wrap shadow-xs"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1F2420] dark:text-dark-text truncate">
                              {claim.ngoId?.organizationName || claim.ngoId?.name || "NGO Shelter"}
                            </p>
                            <p className="text-[11px] text-[#756F67] dark:text-dark-muted font-medium">
                              {claim.estimatedBeneficiaries ? `~${claim.estimatedBeneficiaries} beneficiaries · ` : ""}
                              {formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusBadge status={claim.status} />
                            {claim.status === "pending" && (
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionModal({ open: true, type: "confirm", claimId: claim._id, listingId: l._id });
                                    setDonorNote("");
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
                                >
                                  <CheckCircleIcon className="w-3.5 h-3.5" />
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionModal({ open: true, type: "reject", claimId: claim._id, listingId: l._id });
                                    setDonorNote("");
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#A64D45] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
                                >
                                  <XCircleIcon className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              hasNext={page < totalPages}
              hasPrev={page > 1}
            />
          )}
        </>
      )}

      {/* Delete modal */}
      <ConfirmModal
        isOpen={deleteModal.open}
        onClose={() => setDeleteModal({ open: false, id: null })}
        onConfirm={handleDelete}
        title="Delete Listing"
        message="Permanently delete this listing? This cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        loading={actioning}
      />

      {/* Cancel modal */}
      <ConfirmModal
        isOpen={cancelModal.open}
        onClose={() => setCancelModal({ open: false, id: null })}
        onConfirm={handleCancel}
        title="Cancel Listing"
        message="Cancel this listing? It will no longer be visible to NGOs."
        confirmLabel="Cancel Listing"
        variant="danger"
        loading={actioning}
      />

      {/* Confirm/Reject claim modal */}
      <Modal
        isOpen={actionModal.open}
        onClose={() => setActionModal({ open: false, type: "", claimId: null, listingId: null })}
        title={actionModal.type === "confirm" ? "Confirm Claim" : "Reject Claim"}
        size="sm"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setActionModal({ open: false, type: "", claimId: null, listingId: null })}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-[#1F2420] bg-white border border-[#E8E2D8] rounded-xl hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleClaimAction}
              disabled={actioning}
              className={clsx("w-full sm:w-auto px-4 py-2 text-xs font-semibold text-white rounded-xl transition-all cursor-pointer disabled:opacity-60 shadow-xs text-center", actionModal.type === "confirm" ? "bg-[#173D29] hover:bg-[#1E4631]" : "bg-[#A64D45] hover:bg-[#1E4631]")}
            >
              {actioning ? "Processing..." : actionModal.type === "confirm" ? "Confirm" : "Reject"}
            </button>
          </div>
        }
      >
        <p className="text-xs text-[#756F67] mb-3 font-medium">
          {actionModal.type === "confirm"
            ? "The NGO will be notified and can arrange pickup."
            : "The listing will become available again for other NGOs."}
        </p>
        <Textarea
          label={actionModal.type === "confirm" ? "Note to NGO (optional)" : "Reason (optional)"}
          rows={3}
          placeholder={actionModal.type === "confirm" ? "Special instructions, contact info..." : "Why are you rejecting?"}
          value={donorNote}
          onChange={(e) => setDonorNote(e.target.value)}
        />
      </Modal>
    </div>
  );
}
