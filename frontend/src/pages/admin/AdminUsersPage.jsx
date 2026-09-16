import { useEffect, useState, useCallback } from "react";
import { ROLE_LABELS } from "@utils/constants.js";
import { Link, useSearchParams } from "react-router-dom";
import { adminService } from "@services/adminService.js";
import { Pagination } from "@components/ui/Pagination.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useDebounce } from "@hooks/useDebounce.js";
import { format } from "date-fns";
import { MagnifyingGlassIcon, CheckIcon, XMarkIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { Alert } from "@components/ui/Alert.jsx";

// Status configuration matching ResQBite Master Visual System
const statusConfig = {
  active:    { dot: "bg-[#667052]", text: "text-[#667052] dark:text-emerald-400", label: "Active" },
  pending:   { dot: "bg-[#A98245]", text: "text-[#A98245] dark:text-amber-400", label: "Pending" },
  suspended: { dot: "bg-[#A64D45]", text: "text-[#A64D45] dark:text-rose-400", label: "Suspended" },
  rejected:  { dot: "bg-[#A64D45]", text: "text-[#A64D45] dark:text-rose-400", label: "Rejected" },
};

export default function AdminUsersPage() {
  const [searchParams] = useSearchParams();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState(searchParams.get("role") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [confirmModal, setConfirmModal] = useState({ open: false, action: null, userId: null, label: "" });
  const [actionLoading, setActionLoading] = useState(false);
  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(20);
  const debouncedSearch = useDebounce(search, 400);

  useEffect(() => {
    const s = searchParams.get("status");
    const r = searchParams.get("role");
    if (s !== null) setStatusFilter(s);
    if (r !== null) setRoleFilter(r);
  }, [searchParams]);

  const fetchUsers = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setPageError("");
    }
    try {
      const res = await adminService.getUsers({
        page, limit, search: debouncedSearch, role: roleFilter, status: statusFilter,
      });
      setUsers(res.data.data);
      setTotal(res.data.meta.total);
    } catch {
      if (!silent) setPageError("Failed to load users.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, limit, debouncedSearch, roleFilter, statusFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Poll silently every 8s — flags and status updates without showing loader
  useEffect(() => {
    const interval = setInterval(() => fetchUsers(true), 8000);
    return () => clearInterval(interval);
  }, [fetchUsers]);

  const handleDirectAction = async (action, userId, userName) => {
    setActionLoading(true);
    setPageError("");
    try {
      if (action === "approve") {
        await adminService.approveUser(userId);
      } else if (action === "reject") {
        await adminService.rejectUser(userId);
      } else if (action === "reactivate") {
        await adminService.reactivateUser(userId);
      }
      fetchUsers();
    } catch (err) {
      setPageError(err.response?.data?.message || `Failed to ${action} user.`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleActionClick = (action, userId, label) => {
    setConfirmModal({ open: true, action, userId, label });
  };

  const handleConfirmAction = async () => {
    const { action, userId } = confirmModal;
    if (!action || !userId) return;

    // Immediately close modal (0ms) so button cannot be pressed more times
    setConfirmModal({ open: false, action: null, userId: null, label: "" });

    // Optimistically update card status in local state immediately
    if (action === "suspend") {
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, status: "suspended" } : u))
      );
    } else if (action === "approve") {
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, status: "active" } : u))
      );
    } else if (action === "reject") {
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, status: "rejected" } : u))
      );
    }

    setActionLoading(true);
    setPageError("");
    try {
      if (action === "approve") await adminService.approveUser(userId);
      if (action === "reject")  await adminService.rejectUser(userId);
      if (action === "suspend") await adminService.suspendUser(userId);

      fetchUsers(true);
    } catch (err) {
      setPageError(err.response?.data?.message || `Failed to ${action} user.`);
      fetchUsers(true);
    } finally {
      setActionLoading(false);
    }
  };

  if (!users.length && pageError && !loading) {
    return (
      <PageErrorState
        title={pageError}
        onRetry={() => {
          setPageError("");
          setLoading(true);
          fetchUsers();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-up w-full min-w-0 max-w-full">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* ── 1. Page Title & Counter ───────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            User Management
          </h1>
        </div>
        <span className="text-xs font-medium text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {total} Total Users
        </span>
      </div>

      {/* ── 2. Filter Bar (Role & Status tabs side-by-side) ──────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 border-b border-[#E8E2D8] dark:border-dark-border pb-3 w-full min-w-0 max-w-full overflow-hidden">
        {/* Role Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap w-full sm:w-auto min-w-0 max-w-full pb-1 sm:pb-0 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "", label: "All Roles" },
            { key: "donor", label: "Donors" },
            { key: "ngo", label: "Recipients" },
            { key: "volunteer", label: "Delivery Agents" },
            { key: "admin", label: "Admins" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => { setRoleFilter(tab.key); goToPage(1); }}
              className={clsx(
                "flex-shrink-0 px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap transition-all cursor-pointer",
                roleFilter === tab.key
                  ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                  : "text-[#756F67] dark:text-dark-muted hover:bg-white dark:hover:bg-dark-card hover:text-[#1F2420] font-medium"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap w-full sm:w-auto min-w-0 max-w-full pb-1 sm:pb-0 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { key: "", label: "All Statuses" },
            { key: "active", label: "Active" },
            { key: "pending", label: "Pending" },
            { key: "suspended", label: "Suspended" },
            { key: "rejected", label: "Rejected" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => { setStatusFilter(tab.key); goToPage(1); }}
              className={clsx(
                "flex-shrink-0 px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap transition-all cursor-pointer",
                statusFilter === tab.key
                  ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                  : "text-[#756F67] dark:text-dark-muted hover:bg-white dark:hover:bg-dark-card hover:text-[#1F2420] font-medium"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── 3. Search Bar & Reset ─────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full min-w-0 max-w-full">
        <div className="relative w-full sm:w-80">
          <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] dark:text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); goToPage(1); }}
            className="w-full h-[42px] pl-10 pr-3.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text placeholder-[#756F67] dark:placeholder-dark-muted focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20 transition-all"
          />
        </div>

        {(roleFilter || statusFilter || search) && (
          <button
            type="button"
            onClick={() => { setSearch(""); setRoleFilter(""); setStatusFilter(""); goToPage(1); }}
            className="text-xs font-semibold text-[#1E4631] dark:text-dark-text hover:underline transition-colors cursor-pointer px-2 py-1 self-start sm:self-auto"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* ── 4. User Table ─────────────────────────────────────────────────── */}
      {loading ? <PageLoader /> : (
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs overflow-hidden w-full min-w-0">
          {!users.length ? (
            <EmptyState icon="👤" title="No users found" description="Try adjusting your filters." />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E8E2D8] dark:divide-dark-border text-xs">
                  <thead className="bg-[#FAF7F2] dark:bg-dark-surface/60">
                    <tr>
                      {["Name / Email", "Role", "Status", "Joined", "Flags", "Actions"].map((h) => (
                        <th
                          key={h}
                          className="px-5 py-3.5 text-left text-[11px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEAE3] dark:divide-dark-border/60">
                    {users.map((u) => {
                      const st = statusConfig[u.status] || { dot: "bg-gray-400", text: "text-[#756F67]", label: u.status };
                      return (
                        <tr
                          key={u._id}
                          className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated/50 transition-colors"
                        >
                          {/* Name / Email */}
                          <td className="px-5 py-3.5">
                            <Link
                              to={`/admin/users/${u._id}`}
                              className="font-semibold text-[#1F2420] dark:text-dark-text hover:text-[#1E4631] dark:hover:text-slate-300 transition-colors text-sm"
                            >
                              {u.name}
                            </Link>
                            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">{u.email}</p>
                            {u.organizationName && (
                              <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 italic">
                                {u.organizationName === "RescueBite HQ" ? "Administrator" : u.organizationName}
                              </p>
                            )}
                          </td>

                          {/* Role Column */}
                          <td className="px-5 py-3.5 font-semibold text-[#1F2420] dark:text-dark-text capitalize text-xs">
                            {ROLE_LABELS[u.role] || u.role}
                          </td>

                          {/* Status Column */}
                          <td className="px-5 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                              <span className={clsx("w-1.5 h-1.5 rounded-full flex-shrink-0", st.dot)} />
                              <span className={st.text}>{st.label}</span>
                            </span>
                          </td>

                          {/* Joined Column */}
                          <td className="px-5 py-3.5 text-[#69706B] dark:text-dark-muted text-xs">
                            {format(new Date(u.createdAt), "dd MMM yyyy")}
                          </td>

                          {/* Flags Column */}
                          <td className="px-5 py-3.5 text-xs">
                            {u.role === "volunteer" ? (() => {
                              const redCount = Math.min(5, Math.max(0, Number(u.redFlagCount || 0)));
                              return (
                                <div className="inline-flex items-center gap-2" title={`${redCount} of 5 Red Flags`}>
                                  <div className="flex items-center gap-1">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <span
                                        key={i}
                                        className={clsx(
                                          "w-2 h-2 rounded-full inline-block transition-colors",
                                          i < redCount
                                            ? "bg-[#B85C5C]"
                                            : "bg-[#D8D6CE] dark:bg-dark-border"
                                        )}
                                      />
                                    ))}
                                  </div>
                                  <span className="font-semibold text-[#69706B] dark:text-dark-muted text-xs">
                                    {redCount}/5
                                  </span>
                                </div>
                              );
                            })() : (
                              <span className="text-[#9A9F9B] dark:text-dark-muted">—</span>
                            )}
                          </td>

                          {/* Actions Column */}
                          <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                            {u.status === "pending" ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleDirectAction("approve", u._id, u.name)}
                                  className="px-3.5 py-1.5 rounded-xl bg-[#667052] text-white font-semibold text-xs hover:bg-[#525B41] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleDirectAction("reject", u._id, u.name)}
                                  className="px-3.5 py-1.5 rounded-xl bg-[#A64D45] text-white font-semibold text-xs hover:bg-[#1E4631] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <Link
                                to={`/admin/users/${u._id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                              >
                                <span>View Details</span>
                                <ArrowRightIcon className="w-3 h-3 text-[#756F67]" />
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="lg:hidden divide-y divide-[#E8E2D8] dark:divide-dark-border">
                {users.map((u) => {
                  const st = statusConfig[u.status] || { dot: "bg-gray-400", text: "text-[#756F67]", label: u.status };
                  return (
                    <div key={u._id} className="p-4 space-y-3">
                      {/* Header: Name + Status */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <Link
                            to={`/admin/users/${u._id}`}
                            className="font-semibold text-sm text-[#1F2420] dark:text-dark-text hover:text-[#1E4631] transition-colors truncate block"
                          >
                            {u.name}
                          </Link>
                          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate">{u.email}</p>
                          {u.organizationName && (
                            <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 italic truncate">
                              {u.organizationName === "RescueBite HQ" ? "Administrator" : u.organizationName}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium flex-shrink-0">
                          <span className={clsx("w-1.5 h-1.5 rounded-full flex-shrink-0", st.dot)} />
                          <span className={st.text}>{st.label}</span>
                        </span>
                      </div>

                      {/* Details Grid */}
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[#756F67] dark:text-dark-muted">Role</span>
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text capitalize mt-0.5">
                            {ROLE_LABELS[u.role] || u.role}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[#756F67] dark:text-dark-muted">Joined</span>
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text mt-0.5">
                            {format(new Date(u.createdAt), "dd MMM yyyy")}
                          </p>
                        </div>
                        {u.role === "volunteer" && (() => {
                          const redCount = Math.min(5, Math.max(0, Number(u.redFlagCount || 0)));
                          return (
                            <div>
                              <span className="text-[#756F67] dark:text-dark-muted">Flags</span>
                              <div className="flex items-center gap-2 mt-0.5">
                                <div className="flex items-center gap-1">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <span
                                      key={i}
                                      className={clsx(
                                        "w-2 h-2 rounded-full inline-block transition-colors",
                                        i < redCount
                                          ? "bg-[#B85C5C]"
                                          : "bg-[#D8D6CE] dark:bg-dark-border"
                                      )}
                                    />
                                  ))}
                                </div>
                                <span className="font-semibold text-[#69706B] dark:text-dark-muted">
                                  {redCount}/5
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Actions */}
                      <div className="pt-2 border-t border-[#EEEAE3] dark:border-dark-border flex justify-end">
                        {u.status === "pending" ? (
                          <div className="flex items-center gap-2 w-full">
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleDirectAction("approve", u._id, u.name)}
                              className="flex-1 px-3 py-2 rounded-xl bg-[#667052] text-white font-semibold text-xs hover:bg-[#525B41] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleDirectAction("reject", u._id, u.name)}
                              className="flex-1 px-3 py-2 rounded-xl bg-[#A64D45] text-white font-semibold text-xs hover:bg-[#1E4631] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <Link
                            to={`/admin/users/${u._id}`}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                          >
                            <span>View Details</span>
                            <ArrowRightIcon className="w-3 h-3 text-[#756F67]" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="border-t border-[#E7E5DF] dark:border-dark-border px-4 py-3">
                  <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} hasNext={hasNext} hasPrev={hasPrev} />
                </div>
              )}
            </>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, action: null, userId: null, label: "" })}
        onConfirm={handleConfirmAction}
        title="Confirm Action"
        message={`Are you sure you want to ${confirmModal.label}? This action will take effect immediately.`}
        confirmLabel="Confirm"
        variant={confirmModal.action === "delete" || confirmModal.action === "reject" || confirmModal.action === "suspend" ? "danger" : "primary"}
        loading={actionLoading}
      />
    </div>
  );
}
