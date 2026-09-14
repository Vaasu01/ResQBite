import { useEffect, useState, useCallback } from "react";
import { paymentService } from "@services/paymentService.js";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { BanknotesIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";

export default function DonorEarningsPage() {
  const [summary, setSummary] = useState({
    totalEarned: 0,
    pendingEarnings: 0,
    creditedEarnings: 0,
    settledEarnings: 0,
    refundedEarnings: 0,
    totalPaidClaims: 0,
  });
  const [earnings, setEarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await paymentService.getDonorEarnings();
      const data = res.data?.data;
      setSummary(data?.summary || { totalEarned: 0, totalPaidClaims: 0 });
      const paidHistory = (data?.earningsHistory || []).filter((item) => (item.price || 0) > 0);
      setEarnings(paidHistory);
    } catch {
      setError("Failed to load donor earnings history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) return <DashboardSkeleton statCount={1} showCharts={false} showTable />;

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {error && (
        <Alert
          type="error"
          message={error}
          onDismiss={() => setError("")}
        />
      )}
      {/* Header */}
      <div>
        <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
          My Earnings & Payouts
        </h1>
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
          Track your food listing earnings on the ResQBite internal ledger and settlement status to your self-declared bank account.
        </p>
      </div>

      {/* Stat Card */}
      <div className="max-w-xs">
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border border-l-4 border-l-[#667052] rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Settled to Bank
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#F4F5F0] text-[#667052] flex items-center justify-center border border-[#CDD3C3]">
              <ShieldCheckIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight mt-3">
            ₹{(summary.settledEarnings || 0).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Earnings History Table */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-5 border-b border-[#EEEAE3] dark:border-dark-border">
          <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">Payout & Settlement History</h2>
        </div>

        {!earnings.length ? (
          <EmptyState
            icon="💳"
            title="No payout history yet"
            description="When recipients claim and pay for your food items, your earnings history will appear here."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
                <thead className="bg-[#FAF7F2] dark:bg-dark-surface">
                  <tr>
                    {["Food Item & Recipient", "Item Price", "Platform Fee", "Your Earnings (95%)", "Ledger / Settlement Status", "Date & Time"].map((h) => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-card divide-y divide-[#EEEAE3] dark:divide-dark-border">
                  {earnings.map((item) => {
                    return (
                      <tr key={item._id} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated transition-colors">
                        <td className="px-5 py-3.5 max-w-[260px]">
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text truncate">{item.foodTitle}</p>
                          <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 truncate">
                            Claimed by: {item.recipientName}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-[#1F2420] dark:text-dark-text">
                          ₹{item.price}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-gray-500">
                          -₹{item.platformFee}
                        </td>
                        <td className="px-5 py-3.5 font-bold whitespace-nowrap text-[#173D29] text-sm">
                          +₹{item.donorAmount}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {item.paymentStatus === "refund_pending" ? (
                            <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Refund Initiated
                            </span>
                          ) : item.paymentStatus === "refunded" || item.donorAmountState === "REFUNDED" ? (
                            <span className="inline-flex items-center gap-1.5 text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full border border-gray-300 text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                              Refunded
                            </span>
                          ) : item.donorAmountState === "SETTLED" ? (
                            <span className="inline-flex items-center gap-1.5 text-[#667052] bg-[#F4F5F0] px-2.5 py-1 rounded-full border border-[#CDD3C3] text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#667052]" />
                              Settled to Bank
                            </span>
                          ) : item.donorAmountState === "CREDITED" ? (
                            <span className="inline-flex items-center gap-1.5 text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              Credited to ResQBite Ledger
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Pending Delivery
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#756F67] dark:text-dark-muted whitespace-nowrap">
                          {item.createdAt ? format(new Date(item.createdAt), "dd MMM yyyy, HH:mm") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {earnings.map((item) => (
                <div key={item._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text truncate">{item.foodTitle}</p>
                      <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate">
                        Claimed by: {item.recipientName}
                      </p>
                    </div>
                    <span className="font-bold text-sm text-[#173D29] whitespace-nowrap">
                      +₹{item.donorAmount}
                    </span>
                  </div>

                  <div className="p-3 bg-[#FAF7F2] dark:bg-dark-surface rounded-xl text-xs space-y-1.5 border border-[#E8E2D8] dark:border-dark-border">
                    <div className="flex items-center justify-between">
                      <span className="text-[#756F67] dark:text-dark-muted">Item Price:</span>
                      <span className="font-medium text-[#1F2420] dark:text-dark-text">₹{item.price}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#756F67] dark:text-dark-muted">Platform Fee:</span>
                      <span className="font-medium text-gray-500">-₹{item.platformFee}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-[#E8E2D8] dark:border-dark-border text-[11px]">
                      <span className="text-[#756F67] dark:text-dark-muted">Date:</span>
                      <span className="text-[#756F67] dark:text-dark-muted">
                        {item.createdAt ? format(new Date(item.createdAt), "dd MMM yyyy, HH:mm") : "—"}
                      </span>
                    </div>
                  </div>

                  <div className="pt-0.5">
                    {item.paymentStatus === "refund_pending" ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Refund Initiated
                      </span>
                    ) : item.paymentStatus === "refunded" || item.donorAmountState === "REFUNDED" ? (
                      <span className="inline-flex items-center gap-1.5 text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full border border-gray-300 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                        Refunded
                      </span>
                    ) : item.donorAmountState === "SETTLED" ? (
                      <span className="inline-flex items-center gap-1.5 text-[#667052] bg-[#F4F5F0] px-2.5 py-1 rounded-full border border-[#CDD3C3] text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#667052]" />
                        Settled to Bank
                      </span>
                    ) : item.donorAmountState === "CREDITED" ? (
                      <span className="inline-flex items-center gap-1.5 text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        Credited to ResQBite Ledger
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Pending Delivery
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
