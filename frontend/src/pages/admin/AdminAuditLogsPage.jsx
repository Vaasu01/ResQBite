import { useEffect, useState, useCallback } from "react";
import { adminService } from "@services/adminService.js";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(25);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getAuditLogs({ page, limit });
      setLogs(res.data.data);
      setTotal(res.data.meta.total);
    } catch {
      setError("Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [page, limit]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  return (
    <div className="space-y-6 animate-fade-up">
      {error && (
        <Alert
          type="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}
      {/* Page Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Audit Logs
          </h1>
        </div>
        <span className="text-xs font-medium text-[#756F67] dark:text-dark-muted bg-white dark:bg-dark-card px-3.5 py-1.5 rounded-xl border border-[#E8E2D8] dark:border-dark-border shadow-xs">
          {total} entries
        </span>
      </div>

      {loading ? <PageLoader /> : (
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs overflow-hidden">
          {!logs.length ? (
            <EmptyState icon="📜" title="No audit logs yet" description="Audit log events will appear here as system actions occur." />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E8E2D8] dark:divide-dark-border text-xs">
                  <thead className="bg-[#FAF7F2] dark:bg-dark-surface/60">
                    <tr>
                      {["Timestamp", "Actor", "Role", "Action", "Status"].map((h) => (
                        <th key={h} className="px-5 py-3.5 text-left text-[11px] font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEAE3] dark:divide-dark-border/60">
                    {logs.map((log) => (
                      <tr key={log._id} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated/50 transition-colors">
                        <td className="px-5 py-3.5 text-xs text-[#756F67] dark:text-dark-muted whitespace-nowrap">
                          {format(new Date(log.createdAt), "dd MMM yyyy, HH:mm")}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#1F2420] dark:text-dark-text">
                          {typeof log.actorId === "object" && log.actorId !== null ? (
                            <div>
                              <p className="font-semibold text-[#1F2420] dark:text-dark-text capitalize">
                                {log.actorId.organizationName || log.actorId.name || log.actorId.email}
                              </p>
                              {log.actorId.email && log.actorId.email !== (log.actorId.organizationName || log.actorId.name) && (
                                <p className="text-[11px] text-[#756F67] dark:text-dark-muted font-normal mt-0.5">{log.actorId.email}</p>
                              )}
                            </div>
                          ) : (
                            <span className="font-medium text-[#756F67] dark:text-dark-muted">
                              {log.actorRole === "system" || !log.actorId ? "System" : `User (${log.actorRole})`}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-[#756F67] dark:text-dark-muted capitalize">{log.actorRole}</td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-[#1F2420] dark:text-dark-text whitespace-nowrap">
                          {log.action.replace(/\./g, " › ")}
                        </td>
                        <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span className={clsx("w-1.5 h-1.5 rounded-full flex-shrink-0", log.success ? "bg-[#667052]" : "bg-[#A64D45]")} />
                            <span className={log.success ? "text-[#667052]" : "text-[#A64D45]"}>
                              {log.success ? "Success" : "Failed"}
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="lg:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border/60">
                {logs.map((log) => {
                  const actorText = typeof log.actorId === "object" && log.actorId !== null
                    ? (log.actorId.organizationName || log.actorId.name || log.actorId.email)
                    : (log.actorRole === "system" || !log.actorId ? "System" : `User (${log.actorRole})`);
                  const actorEmail = typeof log.actorId === "object" && log.actorId?.email && log.actorId.email !== actorText
                    ? log.actorId.email
                    : null;

                  return (
                    <div key={log._id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
                          {log.action.replace(/\./g, " › ")}
                        </p>
                        <span className="inline-flex items-center gap-1.5 font-medium text-xs flex-shrink-0">
                          <span className={clsx("w-1.5 h-1.5 rounded-full flex-shrink-0", log.success ? "bg-[#667052]" : "bg-[#A64D45]")} />
                          <span className={log.success ? "text-[#667052]" : "text-[#A64D45]"}>
                            {log.success ? "Success" : "Failed"}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-[#1F2420] dark:text-dark-text truncate block">{actorText}</span>
                          {actorEmail && <span className="text-[11px] text-[#756F67] dark:text-dark-muted truncate block">{actorEmail}</span>}
                        </div>
                        <span className="px-2 py-0.5 text-[11px] font-medium text-[#756F67] dark:text-dark-muted bg-[#FAF7F2] dark:bg-dark-surface rounded-md border border-[#E8E2D8] dark:border-dark-border capitalize flex-shrink-0">
                          {log.actorRole}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#756F67] dark:text-dark-muted pt-1 border-t border-[#EEEAE3] dark:border-dark-border/40">
                        {format(new Date(log.createdAt), "dd MMM yyyy, HH:mm")}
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
        </div>
      )}
    </div>
  );
}
