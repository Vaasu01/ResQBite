import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { listingService } from "@services/listingService.js";
import { claimService } from "@services/claimService.js";
import { StatCard, Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge, Badge } from "@components/ui/Badge.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { FoodMap } from "@components/map/FoodMap.jsx";
import { ListingCard } from "@components/listings/ListingCard.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import {
  ClipboardDocumentListIcon, CheckCircleIcon, ClockIcon,
  PlusCircleIcon, BellAlertIcon, XCircleIcon, ArrowRightIcon, MapPinIcon, ExclamationTriangleIcon, UserGroupIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

import { DonorBankOnboardingModal } from "@components/auth/DonorBankOnboardingModal.jsx";
import { BanknotesIcon as BanknotesIconOutline } from "@heroicons/react/24/outline";

export default function DonorDashboard() {
  const { user, refreshUser } = useAuth();
  const [stats,           setStats]           = useState({ total: 0, delivered: 0, expired: 0, peopleFed: 0 });
  const [pendingClaims,   setPendingClaims]   = useState([]);
  const [recentListings,  setRecentListings]  = useState([]);
  const [loading,         setLoading]         = useState(true);
  const [actionModal,     setActionModal]     = useState({ open: false, type: "", claimId: null });
  const [cancelModal,     setCancelModal]     = useState({ open: false, id: null });
  const [bankModalOpen,   setBankModalOpen]   = useState(false);
  const [actioning,       setActioning]       = useState(false);
  const [pageError,       setPageError]       = useState("");

  const hasBankDetails = Boolean(
    user?.bankDetails?.verificationStatus === "SELF_DECLARED" ||
    user?.bankDetails?.isVerified ||
    user?.bankDetails?.accountNumberMasked ||
    user?.onboardingStep === "bank_provided" ||
    (user?.bankDetails?.accountHolderName && user?.bankDetails?.ifscCode)
  );

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [listRes, claimRes] = await Promise.all([
        listingService.getMyListings({ limit: 100, sort: "createdAt:desc" }),
        claimService.getAll({ limit: 100 }),
      ]);
      const listings   = listRes.data.data  || [];
      const allClaims  = claimRes.data.data || [];
      setRecentListings(listings.slice(0, 10));
      setPendingClaims(allClaims.filter((c) => c.status === "pending"));
      
      const totalPeopleFed = allClaims.reduce((sum, c) => sum + (Number(c.estimatedBeneficiaries) || 0), 0);

      setStats({
        total:      listRes.data.meta?.total || listings.length,
        delivered:  listings.filter((l) => l.status === "delivered").length,
        expired:    listings.filter((l) => l.status === "expired").length,
        peopleFed:  totalPeopleFed,
      });
    } catch { /* non-fatal */ }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => {
    if (refreshUser) refreshUser();
    fetchAll();
    const interval = setInterval(() => {
      fetchAll(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [fetchAll, refreshUser]);

  const runAction = async () => {
    setActioning(true);
    setPageError("");
    try {
      if (actionModal.type === "confirm") {
        await claimService.confirm(actionModal.claimId);
      } else {
        await claimService.reject(actionModal.claimId);
      }
      setActionModal({ open: false, type: "", claimId: null });
      fetchAll();
    } catch (err) {
      setPageError(err.response?.data?.message || "Action failed.");
    } finally { setActioning(false); }
  };

  const handleCancelListing = async () => {
    setActioning(true);
    setPageError("");
    try {
      await listingService.updateStatus(cancelModal.id, "cancelled");
      setCancelModal({ open: false, id: null });
      fetchAll();
    } catch (err) {
      setPageError(err.response?.data?.message || "Cancel failed.");
    } finally { setActioning(false); }
  };

  if (loading) return <DashboardSkeleton statCount={4} showCharts={false} showTable />;

  return (
    <ErrorBoundary>
      <div className="space-y-6 animate-fade-up">
        {pageError && (
          <Alert
            type="error"
            message={pageError}
            onDismiss={() => setPageError("")}
          />
        )}
        {/* Header */}
        <div>
          <h1 className="font-serif text-xl sm:text-2xl lg:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Welcome back, {user?.organizationName || user?.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Thank you for rescuing food and reducing waste.
          </p>
        </div>

        {/* Bank Onboarding Alert Banner */}
        {!hasBankDetails && (
          <div className="bg-[#E5ECE7] dark:bg-dark-card border border-[#C2D4C8] dark:border-dark-border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-dark-surface text-[#1E4631] flex items-center justify-center flex-shrink-0 border border-[#C2D4C8]">
                <BanknotesIconOutline className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">Complete your bank details before listing food.</h3>
                <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
                  Save your self-declared bank details to list food donations and receive internal ledger settlements.
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => setBankModalOpen(true)} className="w-full sm:w-auto">
              Provide Bank Details
            </Button>
          </div>
        )}

        <DonorBankOnboardingModal
          isOpen={bankModalOpen}
          onClose={() => setBankModalOpen(false)}
          onSuccess={() => {
            if (refreshUser) refreshUser();
            fetchAll();
          }}
        />


        {/* Stat cards following ResQBite master theme */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Listings */}
          <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between group hover:border-[#173D29]/40 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                Total Listings
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
                <ClipboardDocumentListIcon className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text">
                {stats.total}
              </div>
            </div>
          </div>

          {/* Card 2: People Fed */}
          <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between group hover:border-[#173D29]/40 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                People Fed
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
                <UserGroupIcon className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text">
                {stats.peopleFed.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Card 3: Delivered */}
          <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between group hover:border-[#173D29]/40 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                Delivered
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
                <CheckCircleIcon className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text">
                {stats.delivered}
              </div>
            </div>
          </div>

          {/* Card 4: Expired */}
          <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between group hover:border-[#173D29]/40 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                Expired
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
                <ExclamationTriangleIcon className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text">
                {stats.expired}
              </div>
            </div>
          </div>
        </div>


        {/* Pending claims action panel */}
        {pendingClaims.length > 0 && (
          <div className="bg-[#FAF7F2] dark:bg-dark-surface border border-[#EEEAE3] dark:border-dark-border rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EEEAE3] dark:border-dark-border bg-white dark:bg-dark-card">
              <div className="flex items-center gap-2">
                <BellAlertIcon className="w-5 h-5 text-[#173D29]" />
                <span className="text-xs sm:text-sm font-semibold text-[#1F2420] dark:text-dark-text">
                  {pendingClaims.length} Claim{pendingClaims.length > 1 ? "s" : ""} Awaiting Your Response
                </span>
              </div>
              {pendingClaims.length > 5 && (
                <Link to="/donor/listings" className="text-xs text-[#1E4631] font-semibold hover:text-[#173D29]">
                  View all →
                </Link>
              )}
            </div>
            <div className="divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {pendingClaims.slice(0, 5).map((claim) => (
                <div key={claim._id} className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-5 py-3.5 hover:bg-white transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#1F2420] dark:text-dark-text truncate">
                      {claim.listingId?.title || "Food Listing"}
                    </p>
                    <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
                      By <span className="font-semibold text-[#1F2420]">{claim.ngoId?.organizationName || claim.ngoId?.name || "NGO"}</span>
                      {claim.estimatedBeneficiaries && ` · ~${claim.estimatedBeneficiaries} beneficiaries`}
                    </p>
                    {claim.ngoNote && (
                      <p className="text-xs text-[#756F67] dark:text-dark-muted italic mt-0.5 truncate">{claim.ngoNote}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setActionModal({ open: true, type: "confirm", claimId: claim._id })}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
                    >
                      <CheckCircleIcon className="w-3.5 h-3.5" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionModal({ open: true, type: "reject", claimId: claim._id })}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#A64D45] hover:bg-[#1E4631] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs"
                    >
                      <XCircleIcon className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <Link to={`/donor/listings/${claim.listingId?._id || claim.listingId}`} className="flex-1 sm:flex-none">
                      <button
                        type="button"
                        className="w-full inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D8] text-[#1F2420] hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] text-xs font-semibold transition-all cursor-pointer shadow-xs"
                      >
                        Details
                      </button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Available Food Listings (unclaimed) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-serif text-lg sm:text-xl lg:text-2xl font-semibold text-[#1F2420] dark:text-dark-text">
              Available Food Listings
            </h2>
            <Link to="/donor/listings" className="text-xs sm:text-sm text-[#1E4631] font-semibold hover:text-[#173D29] flex items-center gap-1 transition-colors">
              View all <ArrowRightIcon className="w-3.5 h-3.5" />
            </Link>
          </div>

          {(() => {
            const availableListings = recentListings.filter((l) => l.status === "available");
            if (!availableListings.length) {
              return (
                <EmptyState
                  icon="🍱"
                  title="No available unclaimed listings right now"
                  description="All active listings have been claimed or you haven't posted one yet."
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
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {availableListings.map((item) => (
                  <ListingCard
                    key={item._id}
                    listing={item}
                    linkBase="/donor/listings"
                    onCancel={(id) => setCancelModal({ open: true, id })}
                  />
                ))}
              </div>
            );
          })()}
        </div>

        {/* Cancel modal */}
        <ConfirmModal
          isOpen={cancelModal.open}
          onClose={() => setCancelModal({ open: false, id: null })}
          onConfirm={handleCancelListing}
          title="Cancel Listing"
          message="Cancel this listing? It will no longer be visible to NGOs."
          confirmLabel="Cancel Listing"
          variant="danger"
          loading={actioning}
        />

        {/* Confirm/Reject modal */}
        <ConfirmModal
          isOpen={actionModal.open}
          onClose={() => setActionModal({ open: false, type: "", claimId: null })}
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
      </div>
    </ErrorBoundary>
  );
}
