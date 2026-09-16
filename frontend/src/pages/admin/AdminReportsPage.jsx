import { useEffect, useState, useCallback } from "react";
import { ROLE_LABELS } from "@utils/constants.js";
import { reportService } from "@services/reportService.js";
import { Button } from "@components/ui/Button.jsx";
import { Badge, StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useDebounce } from "@hooks/useDebounce.js";
import { format } from "date-fns";
import {
  BuildingOffice2Icon,
  UserIcon,
  ShieldExclamationIcon,
  ArrowRightIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function AdminReportsPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [modalError, setModalError] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("all"); // 'all', 'ngo', 'volunteer'
  const [statusFilter, setStatusFilter] = useState("all"); // 'all', 'pending', 'suspended', 'cancelled'
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  
  // Detail Inspection Modal State
  const [selectedReport, setSelectedReport] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [showSuspendForm, setShowSuspendForm] = useState(false);

  // Suspension Form State
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(12);

  const fetchReports = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setPageError("");
    }
    try {
      const params = { page, limit };
      if (targetTypeFilter !== "all") params.targetType = targetTypeFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      const res = await reportService.getAllReports(params);
      setReports(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch {
      if (!silent) setPageError("Failed to load reports.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, limit, targetTypeFilter, statusFilter, debouncedSearch, setTotal]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

// Helper to safely format dates without throwing RangeError on invalid values
const formatDateSafe = (dateVal, fmtStr = "dd MMM yyyy, HH:mm") => {
  if (!dateVal) return "N/A";
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "N/A";
  return format(d, fmtStr);
};

// Helper to format ISO datetime-local string
const getISOStringForPicker = (dateObj) => {
  const tzOffset = dateObj.getTimezoneOffset() * 60000;
  return new Date(dateObj.getTime() - tzOffset).toISOString().slice(0, 16);
};

  const openDetailModal = (report) => {
    setSelectedReport(report);
    setShowSuspendForm(false);
    setModalError("");
    setDetailModalOpen(true);
  };

  const handleCancelReport = async (reportId) => {
    setActionLoading(true);
    setModalError("");
    try {
      try {
        await adminService.cancelReport(reportId);
      } catch (_) {
        await reportService.cancelReport(reportId);
      }
      if (selectedReport) {
        setSelectedReport((prev) => (prev ? { ...prev, status: "cancelled" } : null));
      }
      setReports((prev) =>
        prev.map((r) => (r._id === reportId ? { ...r, status: "cancelled" } : r))
      );
      fetchReports();
    } catch (err) {
      setModalError(err.response?.data?.message || "Failed to cancel report.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSuspendSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    if (!toDate) {
      setModalError("Please select a suspension To date.");
      return;
    }

    const selectedTo = new Date(toDate).getTime();
    const minAllowedTo = Date.now() + (7 * 24 * 60 * 60 * 1000) - (60 * 1000);
    const maxAllowedTo = Date.now() + (14 * 24 * 60 * 60 * 1000) + (60 * 1000);

    if (selectedTo < minAllowedTo) {
      setModalError("Suspension period must be set to at least 7 days from current date/time.");
      return;
    }
    if (selectedTo > maxAllowedTo) {
      setModalError("Suspension period cannot exceed 14 days from current date/time.");
      return;
    }

    const reportToSuspend = selectedReport;
    const targetUser = reportToSuspend?.reportedUserId || {};
    const roleLabel = ROLE_LABELS[targetUser.role] || "Recipient";
    const suspendIso = new Date(toDate).toISOString();

    // 1. Immediately dismiss modal (0ms) so admin cannot click multiple times
    setShowSuspendForm(false);
    setDetailModalOpen(false);
    setSelectedReport(null);

    // 2. Immediately update card status optimistically on screen
    setReports((prev) =>
      prev.map((r) => {
        if (r._id !== reportToSuspend._id) return r;
        const updatedTarget = typeof r.reportedUserId === "object" && r.reportedUserId
          ? { ...r.reportedUserId, status: "suspended" }
          : { status: "suspended" };
        const updatedClaim = typeof r.claimId === "object" && r.claimId
          ? {
              ...r.claimId,
              ngoId: typeof r.claimId.ngoId === "object" && r.claimId.ngoId
                ? { ...r.claimId.ngoId, status: "suspended" }
                : r.claimId.ngoId,
              volunteerId: typeof r.claimId.volunteerId === "object" && r.claimId.volunteerId
                ? { ...r.claimId.volunteerId, status: "suspended" }
                : r.claimId.volunteerId,
            }
          : r.claimId;
        return {
          ...r,
          status: "action_taken",
          actionTaken: `${targetUser.role || "user"}_suspended`,
          reportedUserId: updatedTarget,
          claimId: updatedClaim,
        };
      })
    );

    setActionLoading(true);
    try {
      await reportService.suspendNgoFromReport(reportToSuspend._id, {
        suspendedUntil: suspendIso,
      });
      // Silently sync in background without showing full-page loader
      fetchReports(true);
    } catch (err) {
      setPageError(err.response?.data?.message || `Failed to suspend ${roleLabel}.`);
      fetchReports(true);
    } finally {
      setActionLoading(false);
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
      {/* Header & Filter Controls */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              Platform Reports Management
            </h1>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">
              Review delivery reports filed by volunteers and NGOs and manage user account suspensions.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
            {total} {total === 1 ? "Total Report" : "Total Reports"}
          </span>
        </div>

        {/* Filter Controls Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between flex-wrap gap-3 pt-3 border-b border-[#E8E2D8] dark:border-dark-border pb-3">
          {/* Search Input Box */}
          <div className="relative w-full sm:w-80">
            <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] dark:text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                goToPage(1);
              }}
              className="w-full h-[42px] pl-10 pr-3.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text placeholder-[#756F67] dark:placeholder-dark-muted focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20 transition-all"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center flex-wrap gap-2 text-xs w-full sm:w-auto">
            {/* Target Type Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap max-w-full pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {[
                { key: "all", label: "All Reports" },
                { key: "ngo", label: "Against Recipients" },
                { key: "volunteer", label: "Against Delivery Agents" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setTargetTypeFilter(tab.key); goToPage(1); }}
                  className={clsx(
                    "px-3.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap",
                    targetTypeFilter === tab.key
                      ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                      : "text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] hover:text-[#1F2420] font-medium"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap max-w-full pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {[
                { key: "all", label: "All Statuses" },
                { key: "pending", label: "Pending" },
                { key: "suspended", label: "Suspended" },
                { key: "cancelled", label: "Cancelled" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setStatusFilter(tab.key); goToPage(1); }}
                  className={clsx(
                    "px-3.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap",
                    statusFilter === tab.key
                      ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                      : "text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] hover:text-[#1F2420] font-medium"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(search || targetTypeFilter !== "all" || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => { setSearch(""); setTargetTypeFilter("all"); setStatusFilter("all"); goToPage(1); }}
                className="text-xs font-semibold text-[#1E4631] dark:text-dark-text hover:underline transition-colors cursor-pointer px-2 py-1 self-start sm:self-auto"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <PageLoader />
      ) : !reports.length ? (
        <EmptyState
          icon="📋"
          title="No reports found"
          description="There are currently no reports matching your selected filter criteria."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {reports.map((r) => {
              const reporter = (r && typeof r.reporterId === "object" && r.reporterId) ? r.reporterId : {};
              const claim = (r && typeof r.claimId === "object" && r.claimId) ? r.claimId : {};
              const listing = (claim && typeof claim.listingId === "object" && claim.listingId) ? claim.listingId : {};

              const rawTarget = (r && typeof r.reportedUserId === "object" && r.reportedUserId && (r.reportedUserId.name || r.reportedUserId.organizationName || r.reportedUserId.email)) ? r.reportedUserId :
                                (r.targetType === "ngo" && claim.ngoId) ? claim.ngoId :
                                (r.targetType === "volunteer" && claim.volunteerId) ? claim.volunteerId :
                                (claim.ngoId || claim.volunteerId || {});

              const isUserSuspended = rawTarget.status === "suspended";

              const targetName = rawTarget.organizationName || rawTarget.name || (r.targetType === "ngo" ? "NGO Partner" : "Volunteer");
              const targetEmail = rawTarget.email || rawTarget.phone || "";

              return (
                <div
                  key={r._id}
                  className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-[#173D29]/30 transition-all duration-200 p-5 flex flex-col justify-between group min-h-[220px]"
                >
                  <div className="space-y-3">
                    {/* Top Row: Reported User Title & Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-[#1F2420] dark:text-dark-text line-clamp-1">
                          {targetName}
                        </h3>
                        {targetEmail && (
                          <p className="text-xs text-[#756F67] dark:text-dark-muted truncate mt-0.5">
                            {targetEmail}
                          </p>
                        )}
                      </div>
                      <StatusBadge status={isUserSuspended || r.status === "action_taken" ? "suspended" : ["cancelled", "dismissed"].includes(r.status) ? "cancelled" : "pending"} />
                    </div>

                    {/* Details Box */}
                    <div className="space-y-1.5 text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface/60 p-3.5 rounded-xl border border-[#EEEAE3] dark:border-dark-border/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#40403D] dark:text-dark-text">Filed By:</span>
                        <span className="truncate font-medium text-[#756F67] dark:text-dark-text">
                          {reporter.organizationName || reporter.name || "Reporter"} ({reporter.role || "User"})
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#40403D] dark:text-dark-text">Task:</span>
                        <span className="truncate font-medium text-[#756F67] dark:text-dark-text">
                          {listing.title || "Food Delivery"}
                        </span>
                      </div>

                      <div className="pt-1.5 border-t border-[#EEEAE3] dark:border-dark-border/60">
                        <span className="font-semibold text-[#40403D] dark:text-dark-text block mb-0.5">Reason:</span>
                        <p className="text-[#756F67] dark:text-dark-text font-medium line-clamp-2">
                          {r.reason}
                        </p>
                      </div>
                    </div>

                    {/* Date */}
                    <div className="text-[11px] text-[#756F67] dark:text-dark-muted font-medium">
                      Reported on {formatDateSafe(r.createdAt)}
                    </div>
                  </div>

                  {/* Footer Action */}
                  <div className="mt-3 pt-3 border-t border-[#EEEAE3] dark:border-dark-border/60 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => openDetailModal(r)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer group-hover:border-[#173D29]/30 shadow-xs"
                    >
                      <span>View Details</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67] group-hover:text-[#1E4631] transition-colors" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} hasNext={hasNext} hasPrev={hasPrev} />
          )}
        </>
      )}

      {/* Report Full Details Modal */}
      {selectedReport && (() => {
        const r = selectedReport;
        const reporter = (r && typeof r.reporterId === "object" && r.reporterId) ? r.reporterId : {};
        const targetUser = (r && typeof r.reportedUserId === "object" && r.reportedUserId) ? r.reportedUserId : {};
        const claim = (r && typeof r.claimId === "object" && r.claimId) ? r.claimId : {};
        const listing = (claim && typeof claim.listingId === "object" && claim.listingId) ? claim.listingId : {};
        const isUserSuspended = targetUser?.status === "suspended";
        const targetRole = targetUser?.role === "volunteer" ? "Volunteer" : "NGO";

        return (
          <Modal
            isOpen={detailModalOpen}
            onClose={() => { setDetailModalOpen(false); setSelectedReport(null); setShowSuspendForm(false); }}
            title="Report Details"
            size="lg"
          >
            <div className="space-y-5 text-xs sm:text-sm">
              {modalError && (
                <Alert
                  type="error"
                  message={modalError}
                  onDismiss={() => setModalError("")}
                />
              )}
              {/* Header Info */}
              <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-[#EEEAE3] dark:border-dark-border">
                <div>
                  <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text flex items-center gap-2">
                    {targetUser.organizationName || targetUser.name || "Reported User"}
                    <span className="font-semibold text-[#756F67] dark:text-dark-muted text-xs bg-[#FAF7F2] dark:bg-dark-surface px-2.5 py-0.5 rounded-lg border border-[#EEEAE3] dark:border-dark-border">
                      {targetRole}
                    </span>
                  </h3>
                  <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">
                    Reported on {formatDateSafe(r.createdAt)}
                  </p>
                </div>

                <StatusBadge status={isUserSuspended || r.status === "action_taken" ? "suspended" : ["cancelled", "dismissed"].includes(r.status) ? "cancelled" : "pending"} />
              </div>

              {/* Grid 2 Column: Reporter & Reported User */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF7F2] dark:bg-dark-surface p-4 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs">
                <div className="space-y-1.5 border-l-2 border-[#173D29] pl-3">
                  <span className="text-[10px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider block">Filed By (Reporter)</span>
                  <p className="font-semibold text-[#1F2420] dark:text-dark-text">{reporter.organizationName || reporter.name || "Reporter"}</p>
                  <p className="text-[#756F67] dark:text-dark-muted capitalize font-medium">{reporter.role}</p>
                  {reporter.phone && <p className="text-[#756F67] dark:text-dark-muted font-mono">{reporter.phone}</p>}
                </div>

                <div className="space-y-1.5 border-l-2 border-[#E8E2D8] pl-3">
                  <span className="text-[10px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider block">Reported User</span>
                  <p className="font-semibold text-[#1F2420] dark:text-dark-text">{targetUser.organizationName || targetUser.name || "Reported User"}</p>
                  <p className="text-[#756F67] dark:text-dark-muted capitalize font-medium">{targetRole}</p>
                  {targetUser.phone && <p className="text-[#756F67] dark:text-dark-muted font-mono">{targetUser.phone}</p>}
                </div>
              </div>

              {/* Delivery Task Info */}
              <div className="bg-[#FAF7F2] dark:bg-dark-surface p-4 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs space-y-1">
                <span className="text-[10px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider block">Associated Task</span>
                <p className="font-semibold text-[#1F2420] dark:text-dark-text text-sm">{listing.title || "Food Delivery"}</p>
                <p className="text-[#756F67] dark:text-dark-muted capitalize font-medium">Task Status: {claim.status?.replace(/_/g, " ") || "N/A"}</p>
              </div>

              {/* Reason / Comments */}
              <div className="bg-[#FAF7F2] dark:bg-dark-surface p-4 rounded-xl border border-[#EEEAE3] dark:border-dark-border text-xs space-y-1">
                <span className="text-[10px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider block">Report Reason & Comments</span>
                <p className="text-[#1F2420] dark:text-dark-text font-semibold whitespace-pre-wrap">{r.reason}</p>
              </div>

              {/* Action Form / Buttons */}
              {!isUserSuspended && (r.status === "pending" || !r.status) && (
                <div className="pt-3 border-t border-[#EEEAE3] dark:border-dark-border space-y-4">
                  {!showSuspendForm ? (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleCancelReport(r._id)}
                        className="px-4 py-2 text-xs font-semibold text-[#1F2420] bg-white border border-[#E8E2D8] rounded-xl hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs disabled:opacity-60"
                      >
                        Cancel Report
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          const defaultToDate = new Date(now.getTime() + (7 * 24 * 60 + 5) * 60 * 1000);
                          setFromDate(getISOStringForPicker(now));
                          setToDate(getISOStringForPicker(defaultToDate));
                          setShowSuspendForm(true);
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#A64D45] hover:bg-[#1E4631] rounded-xl transition-all cursor-pointer shadow-xs"
                      >
                        Suspend User
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSuspendSubmit} className="bg-[#FAF7F2] dark:bg-dark-surface p-4 rounded-xl border border-[#EEEAE3] dark:border-dark-border space-y-4">
                      <h4 className="font-semibold text-[#1F2420] dark:text-dark-text text-xs uppercase tracking-wider">
                        Configure {targetRole} Suspension
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">Suspension From *</label>
                          <input
                            type="datetime-local"
                            disabled
                            value={fromDate}
                            className="w-full px-3 py-2 text-xs border border-[#EEEAE3] dark:border-dark-border rounded-xl bg-[#FAF7F2] dark:bg-dark-surface/50 text-[#756F67] dark:text-dark-muted cursor-not-allowed font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text mb-1">Suspension To (7 to 14 Days) *</label>
                          <input
                            type="datetime-local"
                            required
                            min={getISOStringForPicker(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 - 60000))}
                            max={getISOStringForPicker(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000 + 60000))}
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface text-[#1F2420] dark:text-dark-text focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20 focus:outline-none font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowSuspendForm(false)}
                          className="px-4 py-2 text-xs font-semibold text-[#1F2420] bg-white border border-[#E8E2D8] rounded-xl hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={actionLoading}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#A64D45] hover:bg-[#1E4631] rounded-xl transition-all cursor-pointer disabled:opacity-60 shadow-xs"
                        >
                          {actionLoading ? "Processing..." : "Confirm & Suspend"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
