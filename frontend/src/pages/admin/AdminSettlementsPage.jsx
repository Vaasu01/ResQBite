import { useEffect, useState, useCallback } from "react";
import { paymentService } from "@services/paymentService.js";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Button } from "@components/ui/Button.jsx";
import { ShieldCheckIcon, ClockIcon } from "@heroicons/react/24/outline";
import { format } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";

export default function AdminSettlementsPage() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [modalError, setModalError] = useState("");
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [settling, setSettling] = useState(false);
  const [form, setForm] = useState({
    settlementReference: "",
    settlementMethod: "",
  });

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const res = await paymentService.getAdminSettlementQueue();
      setQueue(res.data?.data || []);
    } catch {
      setPageError("Failed to load settlement queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const openSettleModal = (claim) => {
    setSelectedClaim(claim);
    setModalError("");
    setForm({
      settlementReference: "",
      settlementMethod: "",
    });
  };

  const handleSettle = async (e) => {
    e.preventDefault();
    setModalError("");
    if (!form.settlementReference.trim()) {
      setModalError("Settlement reference (UTR/Txn ID) is required.");
      return;
    }

    setSettling(true);
    try {
      await paymentService.settleDonorClaim(selectedClaim.claimId, {
        settlementReference: form.settlementReference.trim(),
        settlementMethod: form.settlementMethod.trim(),
      });
      setSelectedClaim(null);
      fetchQueue();
    } catch (err) {
      setModalError(err.response?.data?.message || "Failed to mark settlement.");
    } finally {
      setSettling(false);
    }
  };

  if (loading) return <DashboardSkeleton statCount={2} showCharts={false} showTable />;

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      <div>
        <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
          Donor Settlement Queue
        </h1>
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
          Manage internal ledger settlements for donor earnings from paid food listings.
        </p>
      </div>

      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-5 border-b border-[#EEEAE3] dark:border-dark-border flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">Paid Claims & Payout Ledger</h2>
          <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted">
            Total Claims: {queue.length}
          </span>
        </div>

        {!queue.length ? (
          <EmptyState
            icon="🏦"
            title="No pending settlements"
            description="All donor earnings from paid claims are currently settled."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
                <thead className="bg-[#FAF7F2] dark:bg-dark-surface">
                  <tr>
                    {["Donor & Food Listing", "Bank Account (Self-Declared)", "Donor Payout (95%)", "Ledger Status", "Settlement Ref", "Action"].map((h) => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-card divide-y divide-[#EEEAE3] dark:divide-dark-border">
                  {queue.map((item) => {
                    const isSettled = item.donorAmountState === "SETTLED";
                    const isCredited = item.donorAmountState === "CREDITED";

                    return (
                      <tr key={item.claimId} className="hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated transition-colors">
                        <td className="px-5 py-3.5 max-w-[240px]">
                          <p className="font-semibold text-[#1F2420] dark:text-dark-text truncate">{item.donorName}</p>
                          <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5 truncate">{item.donorEmail}</p>
                          <p className="text-[11px] font-medium text-[#173D29] mt-0.5 truncate">Item: {item.foodTitle}</p>
                        </td>
                        <td className="px-5 py-3.5 max-w-[220px]">
                          <p className="font-medium text-[#1F2420] dark:text-dark-text truncate">{item.accountHolderName}</p>
                          <p className="text-[11px] font-mono text-[#756F67] dark:text-dark-muted mt-0.5">{item.accountNumberMasked}</p>
                          <p className="text-[10px] font-mono text-gray-500 uppercase">IFSC: {item.ifscCode}</p>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-bold text-[#173D29] text-sm">
                          ₹{item.donorAmount}
                          <span className="block text-[10px] font-normal text-gray-500">Total: ₹{item.totalAmount}</span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {isSettled ? (
                            <span className="inline-flex items-center gap-1.5 text-[#667052] bg-[#F4F5F0] px-2.5 py-1 rounded-full border border-[#CDD3C3] text-xs font-semibold">
                              <ShieldCheckIcon className="w-3.5 h-3.5" />
                              SETTLED
                            </span>
                          ) : isCredited ? (
                            <span className="text-xs text-[#1F2420] dark:text-dark-text">
                              Credited (Ready to Settle)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                              <ClockIcon className="w-3.5 h-3.5" />
                              PENDING (Delivery in Progress)
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-[#756F67] dark:text-dark-muted font-mono">
                          {item.settlementReference || "—"}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {isSettled ? (
                            <span className="text-xs text-gray-400 font-medium">Completed</span>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => openSettleModal(item)}
                              disabled={item.donorAmountState === "PENDING"}
                            >
                              Mark SETTLED
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {queue.map((item) => {
                const isSettled = item.donorAmountState === "SETTLED";
                const isCredited = item.donorAmountState === "CREDITED";

                return (
                  <div key={item.claimId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">{item.donorName}</p>
                        <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate">{item.donorEmail}</p>
                        <p className="text-xs font-medium text-[#173D29] mt-0.5">Item: {item.foodTitle}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="font-bold text-[#173D29] text-base">₹{item.donorAmount}</span>
                        <span className="block text-[10px] text-gray-500">Total: ₹{item.totalAmount}</span>
                      </div>
                    </div>

                    <div className="p-3 bg-[#FAF7F2] dark:bg-dark-surface rounded-xl border border-[#E8E2D8] dark:border-dark-border text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[#756F67] dark:text-dark-muted">Bank Holder:</span>
                        <span className="font-medium text-[#1F2420] dark:text-dark-text">{item.accountHolderName}</span>
                      </div>
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-[#756F67] dark:text-dark-muted">Account:</span>
                        <span className="text-[#1F2420] dark:text-dark-text">{item.accountNumberMasked}</span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[#756F67] dark:text-dark-muted">IFSC:</span>
                        <span className="text-[#1F2420] dark:text-dark-text uppercase">{item.ifscCode}</span>
                      </div>
                      {item.settlementReference && (
                        <div className="flex items-center justify-between font-mono text-[11px] pt-1 border-t border-[#E8E2D8] dark:border-dark-border">
                          <span className="text-[#756F67] dark:text-dark-muted">Ref:</span>
                          <span className="text-[#173D29] font-medium">{item.settlementReference}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div>
                        {isSettled ? (
                          <span className="inline-flex items-center gap-1.5 text-[#667052] bg-[#F4F5F0] px-2.5 py-1 rounded-full border border-[#CDD3C3] text-xs font-semibold">
                            <ShieldCheckIcon className="w-3.5 h-3.5" />
                            SETTLED
                          </span>
                        ) : isCredited ? (
                          <span className="text-xs text-[#1F2420] dark:text-dark-text font-medium">
                            Credited (Ready to Settle)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 text-xs font-semibold">
                            <ClockIcon className="w-3.5 h-3.5" />
                            PENDING
                          </span>
                        )}
                      </div>
                      <div>
                        {isSettled ? (
                          <span className="text-xs text-gray-400 font-medium">Completed</span>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => openSettleModal(item)}
                            disabled={item.donorAmountState === "PENDING"}
                          >
                            Mark SETTLED
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Settle Modal */}
      {selectedClaim && (
        <Modal
          isOpen={Boolean(selectedClaim)}
          onClose={() => setSelectedClaim(null)}
          title="Settlement to Donor"
        >
          <form onSubmit={handleSettle} className="space-y-4">
            {modalError && (
              <Alert
                type="error"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="p-3.5 bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border rounded-xl text-xs space-y-1">
              <p className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">{selectedClaim.donorName}</p>
              <p className="text-[#756F67] dark:text-dark-muted">Holder: {selectedClaim.accountHolderName}</p>
              <p className="font-mono text-[#756F67] dark:text-dark-muted">Account: {selectedClaim.accountNumberMasked} | IFSC: {selectedClaim.ifscCode}</p>
              <p className="font-bold text-[#173D29] pt-1 text-sm">Payout Amount: ₹{selectedClaim.donorAmount}</p>
            </div>

            <Input
              label="Settlement Reference / UTR Number *"
              value={form.settlementReference}
              onChange={(e) => setForm({ ...form, settlementReference: e.target.value })}
              placeholder="e.g. UTR-25229626"
              required
            />

            <Input
              label="Settlement Method"
              value={form.settlementMethod}
              onChange={(e) => setForm({ ...form, settlementMethod: e.target.value })}
              placeholder="NEFT"
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EEEAE3] dark:border-dark-border">
              <Button type="button" variant="outline" onClick={() => setSelectedClaim(null)} disabled={settling}>
                Cancel
              </Button>
              <Button type="submit" loading={settling}>
                Confirm Settlement
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
