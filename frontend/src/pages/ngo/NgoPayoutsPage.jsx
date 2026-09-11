import { useEffect, useState, useCallback } from "react";
import { claimService } from "@services/claimService.js";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { BanknotesIcon } from "@heroicons/react/24/outline";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";

export default function NgoPayoutsPage() {
  const [claims,  setClaims]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await claimService.getAll({ limit: 200, sort: "createdAt:desc" });
      setClaims(res.data.data || []);
    } catch {
      setError("Failed to load payout & delivery expense data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Only paid claims (food price > 0) are tracked in NGO Payouts / Expenses
  const paidClaims = claims.filter((c) => {
    const foodPrice = c.paymentDetails?.totalAmount || c.listingId?.price || 0;
    return foodPrice > 0;
  });

  // Only delivered claims count towards actual successful delivery expenses
  const totalExpenses = paidClaims
    .filter((c) => c.status === "delivered")
    .reduce((sum, c) => {
      const stipend = typeof c.stipendAmount === "number" && !isNaN(c.stipendAmount) ? c.stipendAmount : 0;
      const foodPrice = c.paymentDetails?.totalAmount || c.listingId?.price || 0;
      return sum + stipend + foodPrice;
    }, 0);

  // History includes: successful deliveries + actual refundable outcomes (refund_pending / refunded)
  const historyRecords = paidClaims.filter((c) => {
    if (c.status === "delivered") return true;
    if (["rejected_at_pickup", "expired", "ngo_rejected"].includes(c.status)) {
      return ["refund_pending", "refunded"].includes(c.paymentDetails?.paymentStatus);
    }
    return false;
  });

  const renderStatusBadge = (c, isMobile = false) => {
    const padClass = isMobile ? "px-2.5 py-0.5" : "px-2.5 py-1";
    if (c.status === "delivered") {
      return (
        <span className={`inline-flex items-center gap-1.5 text-[#667052] bg-[#F4F5F0] ${padClass} rounded-full border border-[#CDD3C3] ${isMobile ? "" : "text-xs"} font-semibold`}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#667052]" />
          Received
        </span>
      );
    }

    if (c.paymentDetails?.paymentStatus === "refunded") {
      return (
        <span className={`inline-flex items-center gap-1.5 text-blue-700 bg-blue-50 ${padClass} rounded-full border border-blue-200 ${isMobile ? "" : "text-xs"} font-semibold`}>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          Refunded
        </span>
      );
    }

    if (c.paymentDetails?.paymentStatus === "refund_pending") {
      return (
        <span className={`inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 ${padClass} rounded-full border border-amber-200 ${isMobile ? "" : "text-xs"} font-semibold`}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Refund Initiated
        </span>
      );
    }

    return null;
  };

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
          Payouts & Delivery Expenses
        </h1>
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
          Track shelter delivery stipends, food item costs, and total expense history for received food claims.
        </p>
      </div>

      {/* Stat card */}
      <div className="max-w-xs">
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">Total Expenses</span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] text-[#1E4631] flex items-center justify-center border border-[#C2D4C8]">
              <BanknotesIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight mt-3">
            ₹{totalExpenses.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Expense history table */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-5 border-b border-[#EEEAE3] dark:border-dark-border">
          <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">Expense History</h2>
        </div>

        {!historyRecords.length ? (
          <EmptyState
            icon="💳"
            title="No expense history yet"
            description="Completed food deliveries received by your shelter will appear here."
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
                <thead className="bg-[#FAF7F2] dark:bg-dark-surface">
                  <tr>
                    {["Food Item & Donor", "Delivery Agent", "Distance", "Total Expense", "Status", "Date & Time"].map((h) => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-card divide-y divide-[#EEEAE3] dark:divide-dark-border">
                  {historyRecords.map((c) => {
                    const listing   = typeof c.listingId  === "object" && c.listingId  ? c.listingId  : {};
                    const donor     = typeof listing.donorId === "object" && listing.donorId ? listing.donorId : {};
                    const volunteer = typeof c.volunteerId === "object" && c.volunteerId ? c.volunteerId : {};

                    const foodTitle  = listing.title || "—";
                    const donorName  = donor.organizationName  || donor.name  || "—";
                    const agentName  = volunteer.name || "—";

                    const distance   = typeof c.totalTripDistance === "number" && !isNaN(c.totalTripDistance)
                      ? c.totalTripDistance
                      : typeof c.distanceKm === "number" && !isNaN(c.distanceKm)
                      ? c.distanceKm
                      : null;

                    const stipend    = typeof c.stipendAmount === "number" && !isNaN(c.stipendAmount) ? c.stipendAmount : 0;
                    const foodPrice  = c.paymentDetails?.totalAmount || listing.price || 0;
                    const totalCost  = c.status === "delivered" ? (stipend + foodPrice) : foodPrice;

                    const recordDate = c.deliveredAt || c.updatedAt || c.createdAt;

                    return (
                      <tr key={c._id} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated transition-colors">
                        <td className="px-5 py-3.5 max-w-[220px]">
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text truncate">{foodTitle}</p>
                          <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 truncate">{donorName}</p>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-[#1F2420] dark:text-dark-text font-medium">
                          {agentName}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-[#1F2420] dark:text-dark-text">
                          {distance != null ? `${Number(distance).toFixed(1)} km` : "—"}
                        </td>
                        <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-[#173D29] text-sm">
                          ₹{totalCost}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {renderStatusBadge(c, false)}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#756F67] dark:text-dark-muted whitespace-nowrap font-medium">
                          {recordDate ? format(new Date(recordDate), "dd MMM yyyy, HH:mm") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>

            {/* Mobile stacked */}
            <div className="block md:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {historyRecords.map((c) => {
                const listing   = typeof c.listingId  === "object" && c.listingId  ? c.listingId  : {};
                const donor     = typeof listing.donorId === "object" && listing.donorId ? listing.donorId : {};
                const volunteer = typeof c.volunteerId === "object" && c.volunteerId ? c.volunteerId : {};

                const foodTitle  = listing.title || "—";
                const donorName  = donor.organizationName  || donor.name  || "—";
                const agentName  = volunteer.name || "—";

                const distance = typeof c.totalTripDistance === "number" && !isNaN(c.totalTripDistance)
                  ? c.totalTripDistance
                  : typeof c.distanceKm === "number" && !isNaN(c.distanceKm)
                  ? c.distanceKm
                  : null;

                const stipend = typeof c.stipendAmount === "number" && !isNaN(c.stipendAmount)
                  ? c.stipendAmount
                  : 0;
                const foodPrice = c.paymentDetails?.totalAmount || listing.price || 0;
                const totalCost = c.status === "delivered" ? (stipend + foodPrice) : foodPrice;

                const recordDate = c.deliveredAt || c.updatedAt || c.createdAt;

                return (
                  <div key={c._id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">{foodTitle}</p>
                        <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">{donorName}</p>
                        <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">Agent: {agentName}</p>
                        {distance != null && (
                          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">{Number(distance).toFixed(1)} km</p>
                        )}
                      </div>
                      <span className="font-bold text-sm text-[#173D29] whitespace-nowrap">
                        ₹{totalCost}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1">
                      {renderStatusBadge(c, true)}
                      <span className="text-[#756F67] font-medium">
                        {recordDate ? format(new Date(recordDate), "dd MMM yyyy, HH:mm") : "—"}
                      </span>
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
