import { useEffect, useState, useCallback } from "react";
import { walletService } from "@services/walletService.js";
import { StatCard } from "@components/ui/Card.jsx";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { BanknotesIcon } from "@heroicons/react/24/outline";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";

export default function VolunteerEarningsPage() {
  const [summary,      setSummary]      = useState({ walletBalance: 0, totalEarned: 0, completedDeliveries: 0 });
  const [transactions, setTransactions] = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, tRes] = await Promise.all([
        walletService.getSummary(),
        walletService.getTransactions({ limit: 100 }),
      ]);
      setSummary(sRes.data.data || { walletBalance: 0, totalEarned: 0, completedDeliveries: 0 });
      setTransactions(tRes.data.data || []);
    } catch {
      setError("Failed to load earnings data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <DashboardSkeleton statCount={1} showCharts={false} showTable />;

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {error && (
        <Alert
          type="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}
      {/* Header */}
      <div>
        <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
          My Earnings
        </h1>
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
          Track stipends and wallet credits earned from completed food deliveries.
        </p>
      </div>

      {/* Stat card */}
      <div className="max-w-xs">
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border border-l-4 border-l-[#173D29] rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">Total Earnings</span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] text-[#1E4631] flex items-center justify-center border border-[#C2D4C8]">
              <BanknotesIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight mt-3">
            ₹{(summary.totalEarned || 0).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Credit history table */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-5 border-b border-[#EEEAE3] dark:border-dark-border">
          <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">Credit History</h2>
        </div>

        {!transactions.length ? (
          <EmptyState icon="💳" title="No credit history yet" description="Complete food delivery tasks to start earning stipends." />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
                <thead className="bg-[#FAF7F2] dark:bg-dark-surface">
                  <tr>
                    {["Task & Description", "Distance", "Credited Amount", "Status", "Date & Time"].map((h) => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-card divide-y divide-[#EEEAE3] dark:divide-dark-border">
                  {transactions.map((tx) => {
                    // claim is populated by the backend with listingId and ngoId
                    const claim    = typeof tx.claimId === "object" && tx.claimId ? tx.claimId : null;
                    const listing  = claim?.listingId || {};
                    const donor    = listing?.donorId  || {};
                    const ngo      = claim?.ngoId      || {};

                    const foodTitle  = listing?.title || "—";
                    const donorName  = donor?.organizationName || donor?.name || "—";
                    const ngoName    = ngo?.organizationName   || ngo?.name   || "—";

                    // Always use frozen values — never recalculate
                    const distance  = claim?.totalTripDistance ?? claim?.distanceKm ?? null;
                    const distLabel = distance != null ? `${Number(distance).toFixed(1)} km` : "—";

                    return (
                      <tr key={tx._id} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated transition-colors">
                        <td className="px-5 py-3.5 max-w-[260px]">
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text truncate">{foodTitle}</p>
                          <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 truncate">
                            {donorName} → {ngoName}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-[#1F2420] dark:text-dark-text">
                          {distLabel}
                        </td>
                        <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-[#1F2420] dark:text-dark-text text-sm">
                          +₹{tx.amount}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[#667052] text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#667052]" />
                            Credited
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#756F67] dark:text-dark-muted whitespace-nowrap">
                          {tx.createdAt ? format(new Date(tx.createdAt), "dd MMM yyyy, HH:mm") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {transactions.map((tx) => {
                const claim    = typeof tx.claimId === "object" && tx.claimId ? tx.claimId : null;
                const listing  = claim?.listingId || {};
                const donor    = listing?.donorId  || {};
                const ngo      = claim?.ngoId      || {};

                const foodTitle  = listing?.title || "—";
                const donorName  = donor?.organizationName || donor?.name || "—";
                const ngoName    = ngo?.organizationName   || ngo?.name   || "—";

                const distance  = claim?.totalTripDistance ?? claim?.distanceKm ?? null;
                const distLabel = distance != null ? `${Number(distance).toFixed(1)} km` : null;

                return (
                  <div key={tx._id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text truncate">{foodTitle}</p>
                        <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate">
                          {donorName} → {ngoName}
                        </p>
                      </div>
                      <span className="font-bold text-sm text-[#173D29] whitespace-nowrap">
                        +₹{tx.amount}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="inline-flex items-center gap-1.5 text-[#667052] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#667052]" />
                        Credited
                      </span>
                      {distLabel && (
                        <span className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
                          {distLabel}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-[#756F67] dark:text-dark-muted pt-1 border-t border-[#EEEAE3] dark:border-dark-border/60">
                      {tx.createdAt ? format(new Date(tx.createdAt), "dd MMM yyyy, HH:mm") : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
