import { useEffect, useState, useCallback } from "react";
import { adminService } from "@services/adminService.js";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { PageLoader, Spinner } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { format, differenceInDays } from "date-fns";
import {
  MagnifyingGlassIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function AdminSuspensionsPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [historyModal, setHistoryModal] = useState({ open: false, user: null, history: [], loading: false, error: null });

  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(12);

  const fetchSuspendedUsers = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const res = await adminService.getSuspendedUsers({
        page,
        limit,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        search: search || undefined,
      });
      setUsers(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch {
      setPageError("Failed to load suspended users list.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, roleFilter, statusFilter, search, setTotal]);

  useEffect(() => {
    fetchSuspendedUsers();
  }, [fetchSuspendedUsers]);

  const openHistoryModal = async (u) => {
    setHistoryModal({ open: true, user: u, history: [], loading: true, error: null });
    try {
      const res = await adminService.getUserSuspensionHistory(u._id);
      setHistoryModal({
        open: true,
        user: res.data.data.user || u,
        history: res.data.data.history || [],
        loading: false,
        error: null,
      });
    } catch {
      setHistoryModal({ open: true, user: u, history: [], loading: false, error: "Failed to load suspension history timeline." });
    }
  };

  const formatDateSafe = (dateStr) => {
    if (!dateStr) return "N/A";
    try {
      return format(new Date(dateStr), "dd MMM yyyy, HH:mm");
    } catch {
      return "N/A";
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
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            User Suspensions & History
          </h1>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Directory of all users who have been suspended at least once, with complete suspension audit logs and timelines.
          </p>
        </div>
        <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-surface px-3 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {total} {total === 1 ? "Total Record" : "Total Records"}
        </span>
      </div>

      {/* Search & Filters Side-by-Side */}
      <div className="flex items-center justify-start flex-wrap gap-3 border-b border-[#E8E2D8] dark:border-dark-border pb-3">
        <div className="relative w-full sm:w-64">
          <MagnifyingGlassIcon className="w-4 h-4 text-[#756F67] dark:text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search user name or email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); goToPage(1); }}
            className="w-full h-[42px] pl-10 pr-3.5 text-xs border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text placeholder-[#756F67] dark:placeholder-dark-muted focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20 transition-all"
          />
        </div>

        {/* Role Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap max-w-full pb-1 text-xs [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { label: "All Roles", value: "" },
            { label: "Volunteers", value: "volunteer" },
            { label: "NGOs", value: "ngo" },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => { setRoleFilter(tab.value); goToPage(1); }}
              className={clsx(
                "px-3.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap",
                roleFilter === tab.value
                  ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                  : "text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] hover:text-[#1F2420] font-medium"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap max-w-full pb-1 text-xs [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { label: "All Statuses", value: "" },
            { label: "Active", value: "active" },
            { label: "Suspended", value: "suspended" },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => { setStatusFilter(tab.value); goToPage(1); }}
              className={clsx(
                "px-3.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap",
                statusFilter === tab.value
                  ? "bg-[#E5ECE7] text-[#1E4631] dark:bg-dark-surface dark:text-dark-text border border-[#C2D4C8] font-semibold shadow-xs"
                  : "text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card border border-[#E8E2D8] hover:text-[#1F2420] font-medium"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(search || roleFilter || statusFilter) && (
          <button
            type="button"
            onClick={() => { setSearch(""); setRoleFilter(""); setStatusFilter(""); goToPage(1); }}
            className="text-xs font-semibold text-[#1E4631] dark:text-dark-text hover:underline transition-colors cursor-pointer px-2 py-1 self-start sm:self-auto"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <PageLoader />
      ) : !users.length ? (
        <EmptyState
          icon="🛡️"
          title="No suspension history records found"
          description="There are currently no user accounts with previous or active suspension records."
        />
      ) : (
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse divide-y divide-[#E8E2D8] dark:divide-dark-border text-xs">
              <thead>
                <tr className="bg-[#FAF7F2] dark:bg-dark-surface text-[11px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted">
                  <th className="px-5 py-3.5">User Details</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Current Status</th>
                  <th className="px-5 py-3.5">Red Flags</th>
                  <th className="px-5 py-3.5 text-right">Suspension History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEAE3] dark:divide-dark-border/60 text-xs">
                {users.map((u) => {
                  const redCount = Math.min(5, Math.max(0, Number(u.redFlagCount || 0)));

                  return (
                    <tr key={u._id} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-surface/30 transition-colors">
                      {/* User Details */}
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#1F2420] dark:text-dark-text">
                          {u.organizationName || u.name}
                        </div>
                        <span className="text-xs text-[#756F67] dark:text-dark-muted block">
                          {u.email}
                        </span>
                      </td>

                      {/* Role */}
                      <td className="px-5 py-3.5 font-semibold text-[#1F2420] dark:text-dark-text capitalize">
                        {u.role}
                      </td>

                      {/* Current Status */}
                      <td className="px-5 py-3.5">
                        <StatusBadge status={u.status} />
                      </td>

                      {/* Red Flags */}
                      <td className="px-5 py-3.5">
                        {u.role === "volunteer" ? (
                          <div className="inline-flex items-center gap-1.5" title={`${redCount} of 5 Red Flags`}>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span
                                  key={i}
                                  className={clsx(
                                    "w-2 h-2 rounded-full inline-block",
                                    i < redCount ? "bg-[#A64D45]" : "bg-[#EEEAE3] dark:bg-dark-border"
                                  )}
                                />
                              ))}
                            </div>
                            <span className="font-semibold text-[#1F2420] dark:text-dark-text text-xs">{redCount}/5</span>
                          </div>
                        ) : (
                          <span className="text-[#756F67] dark:text-dark-muted">-</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(u)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                        >
                          <span>View History</span>
                          <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67]" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="lg:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border/60">
            {users.map((u) => {
              const redCount = Math.min(5, Math.max(0, Number(u.redFlagCount || 0)));

              return (
                <div key={u._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">
                        {u.organizationName || u.name}
                      </p>
                      <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate">
                        {u.email}
                      </p>
                    </div>
                    <StatusBadge status={u.status} />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-medium text-[#756F67] dark:text-dark-muted capitalize">
                      Role: <span className="text-[#1F2420] dark:text-dark-text font-semibold">{u.role}</span>
                    </span>

                    {u.role === "volunteer" && (
                      <div className="inline-flex items-center gap-1.5" title={`${redCount} of 5 Red Flags`}>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <span
                              key={i}
                              className={clsx(
                                "w-2 h-2 rounded-full inline-block",
                                i < redCount ? "bg-[#A64D45]" : "bg-[#EEEAE3] dark:bg-dark-border"
                              )}
                            />
                          ))}
                        </div>
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text text-xs">{redCount}/5</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[#EEEAE3] dark:border-dark-border flex justify-end">
                    <button
                      type="button"
                      onClick={() => openHistoryModal(u)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text font-semibold text-xs hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer shadow-xs"
                    >
                      <span>View History</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} hasNext={hasNext} hasPrev={hasPrev} />
          )}
        </div>
      )}

      {/* Complete Suspension History Modal */}
      <Modal
        isOpen={historyModal.open}
        onClose={() => setHistoryModal({ open: false, user: null, history: [], loading: false })}
        title={`Suspension History — ${historyModal.user?.organizationName || historyModal.user?.name || "User"}`}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setHistoryModal({ open: false, user: null, history: [], loading: false })}>
            Close History
          </Button>
        }
      >
        <div className="space-y-5">
          {historyModal.error && (
            <Alert
              type="error"
              message={historyModal.error}
              onDismiss={() => setHistoryModal(prev => ({ ...prev, error: null }))}
            />
          )}
          {/* User Summary Header Card */}
          {historyModal.user && (
            <div className="bg-[#FAF7F2] dark:bg-dark-surface p-4 rounded-xl border border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#1F2420] dark:text-dark-text">
                    {historyModal.user.organizationName || historyModal.user.name}
                  </h3>
                  <span className="font-medium text-[#756F67] dark:text-dark-muted capitalize">
                    ({historyModal.user.role})
                  </span>
                  <StatusBadge status={historyModal.user.status} />
                </div>
                <p className="text-[#756F67] dark:text-dark-muted">{historyModal.user.email} {historyModal.user.phone && `• ${historyModal.user.phone}`}</p>
              </div>

              {historyModal.user.role === "volunteer" && (() => {
                const rCount = Math.min(5, Math.max(0, Number(historyModal.user.redFlagCount || 0)));
                return (
                  <div className="text-right">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#756F67] block mb-0.5">Current Red Flags</span>
                    <div className="inline-flex items-center gap-1.5" title={`${rCount} of 5 Red Flags`}>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <span
                            key={i}
                            className={clsx(
                              "w-2 h-2 rounded-full inline-block",
                              i < rCount ? "bg-[#A64D45]" : "bg-[#EEEAE3] dark:bg-dark-border"
                            )}
                          />
                        ))}
                      </div>
                      <span className="font-semibold text-[#1F2420] dark:text-dark-text text-xs">{rCount}/5</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* History Timeline */}
          {historyModal.loading ? (
            <div className="py-8 text-center"><Spinner size="md" /></div>
          ) : (() => {
            const suspensionLogs = historyModal.history.filter(
              (ev) =>
                !ev.title?.includes("APPROVED") &&
                !ev.title?.includes("REACTIVATED") &&
                ev.type !== "reactivation"
            );
            if (!suspensionLogs.length) {
              return (
                <div className="text-center py-6 text-xs text-[#756F67] dark:text-dark-muted font-medium">
                  No suspension records found for this user.
                </div>
              );
            }
            return (
              <div className="space-y-4">
                {suspensionLogs.map((ev, index) => {
                  const isReactivation = ev.type === "reactivation";
                  const fromDateObj = ev.from ? new Date(ev.from) : null;
                  const toDateObj = ev.to ? new Date(ev.to) : null;
                  const daysDiff = fromDateObj && toDateObj ? Math.max(1, differenceInDays(toDateObj, fromDateObj)) : null;

                  const isSystemTriggered =
                    ev.actor?.toLowerCase() === "system" ||
                    ev.reason?.toLowerCase().includes("accumulated 5") ||
                    ev.reason?.toLowerCase().includes("5 red flags") ||
                    ev.reason?.toLowerCase().includes("automated");
                  const actorLabel = isSystemTriggered ? "System" : "Admin";

                  return (
                    <div
                      key={ev.id || index}
                      className="bg-white dark:bg-dark-card p-4 rounded-xl border border-[#E8E2D8] dark:border-dark-border border-l-4 border-l-[#173D29] shadow-xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="text-sm font-semibold text-[#1F2420] dark:text-dark-text tracking-wide">
                          {ev.title || (isReactivation ? "ACCOUNT REACTIVATED" : "USER SUSPENDED")}
                        </h4>
                        <span className="text-xs font-medium text-[#756F67] dark:text-dark-muted">
                          {format(new Date(ev.createdAt), "dd MMM yyyy, HH:mm")}
                        </span>
                      </div>

                      {/* Period From / To */}
                      {(fromDateObj || toDateObj) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-[#FAF7F2] dark:bg-dark-surface/60 p-2.5 px-3 rounded-lg border border-[#EEEAE3] dark:border-dark-border/60">
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-[#756F67] dark:text-dark-muted block mb-0.5">Suspended From</span>
                            <span className="font-semibold text-[#1F2420] dark:text-dark-text">
                              {fromDateObj ? format(fromDateObj, "dd MMM yyyy, HH:mm") : "N/A"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-[#756F67] dark:text-dark-muted block mb-0.5">Suspended To / Expiry</span>
                            <span className="font-semibold text-[#1F2420] dark:text-dark-text">
                              {toDateObj ? format(toDateObj, "dd MMM yyyy, HH:mm") : "Indefinite"}
                              {daysDiff && ` (${daysDiff} Days)`}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Reason */}
                      <div className="text-xs text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface/40 p-2.5 px-3 rounded-lg border border-[#EEEAE3] dark:border-dark-border/40">
                        <strong className="text-[#1F2420] dark:text-dark-text block mb-0.5 font-semibold">Reason / Audit Log Note:</strong>
                        <p className="text-[#756F67] dark:text-dark-text font-medium">{ev.reason || "Suspension action recorded"}</p>
                      </div>

                      <div className="text-[11px] text-[#756F67] dark:text-dark-muted pt-0.5">
                        Triggered / Initiated By: <strong className="text-[#1F2420] dark:text-dark-text font-semibold">{actorLabel}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </Modal>
    </div>
  );
}
