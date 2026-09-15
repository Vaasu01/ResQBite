import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { adminService } from "@services/adminService.js";
import { Button } from "@components/ui/Button.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Select } from "@components/ui/Select.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { Modal, ConfirmModal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useDebounce } from "@hooks/useDebounce.js";
import { formatDistanceToNow, format } from "date-fns";
import { RejectionDetailsModal } from "@components/common/RejectionDetailsModal.jsx";
import {
  MagnifyingGlassIcon,
  UserPlusIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";

export default function AdminClaimsPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [assignError, setAssignError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Assign volunteer modal
  const [assignModal, setAssignModal] = useState({ open: false, claimId: null });
  const [volunteers, setVolunteers] = useState([]);
  const [volunteersLoading, setVolunteersLoading] = useState(false);
  const [selectedVolunteer, setSelectedVolunteer] = useState("");
  const [volunteerSearch, setVolunteerSearch] = useState("");
  const debouncedSearch = useDebounce(volunteerSearch, 400);
  const [assigning, setAssigning] = useState(false);

  // Cancel modal
  const [cancelModal, setCancelModal] = useState({ open: false, claimId: null });
  const [cancelling, setCancelling] = useState(false);
  const [rejectionModal, setRejectionModal] = useState({ open: false, claim: null });

  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } =
    usePagination(25);

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      let statusQuery = statusFilter;
      if (statusFilter === "pending") {
        statusQuery = "pending,confirmed";
      }
      const res = await claimService.getAll({
        page,
        limit,
        status: statusQuery,
        sort: "createdAt:desc",
      });
      let data = res.data.data || [];
      if (statusFilter === "pending") {
        data = data.filter((c) => !c.volunteerId);
      }
      setClaims(data);
      setTotal(data.length);
    } catch {
      setPageError("Failed to load claims.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter]);

  useEffect(() => { fetchClaims(); }, [fetchClaims]);

  // Load volunteers when assign modal opens or search changes
  useEffect(() => {
    if (!assignModal.open) return;
    setVolunteersLoading(true);
    adminService
      .getUsers({ role: "volunteer", status: "active", limit: 50, search: debouncedSearch })
      .then((res) => setVolunteers(res.data.data || []))
      .catch(() => {})
      .finally(() => setVolunteersLoading(false));
  }, [assignModal.open, debouncedSearch]);

  const openAssignModal = (claimId) => {
    setAssignModal({ open: true, claimId });
    setSelectedVolunteer("");
    setVolunteerSearch("");
    setAssignError("");
  };

  const handleAssign = async () => {
    setAssignError("");
    if (!selectedVolunteer) {
      setAssignError("Please select a volunteer.");
      return;
    }
    setAssigning(true);
    try {
      await claimService.assignVolunteer(assignModal.claimId, selectedVolunteer);
      setAssignModal({ open: false, claimId: null });
      fetchClaims();
    } catch (err) {
      setAssignError(err.response?.data?.message || "Assignment failed.");
    } finally {
      setAssigning(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    setPageError("");
    try {
      await claimService.cancel(cancelModal.claimId, "Cancelled by admin");
      setCancelModal({ open: false, claimId: null });
      fetchClaims();
    } catch (err) {
      setCancelModal({ open: false, claimId: null });
      setPageError(err.response?.data?.message || "Cancel failed.");
    } finally {
      setCancelling(false);
    }
  };

  if (!claims.length && pageError && !loading) {
    return (
      <PageErrorState
        title={pageError}
        onRetry={() => {
          setPageError("");
          setLoading(true);
          fetchClaims();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Claim Management</h1>
        <span className="text-sm text-gray-500">{total} total claims</span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); goToPage(1); }}
          className="w-44"
          placeholder="All Statuses"
        >
          <option value="pending">Pending</option>
          <option value="picked_up">Picked Up</option>
          <option value="delivered">Delivered</option>
          <option value="expired">Expired</option>
        </Select>
        {statusFilter && (
          <Button variant="ghost" size="sm" onClick={() => { setStatusFilter(""); goToPage(1); }}>
            Clear
          </Button>
        )}
      </div>

      {loading ? (
        <PageLoader />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-card overflow-hidden">
          {!claims.length ? (
            <EmptyState icon="📋" title="No claims found" />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {[
                        "Listing",
                        "Recipient",
                        "Delivery Agent",
                        "Beneficiaries",
                        "Status",
                        "Created",
                        "Actions",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {claims.map((c) => (
                      <tr key={c._id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 max-w-[180px]">
                          <p className="font-medium text-gray-900 truncate">
                            {c.listingId?.title || "—"}
                          </p>
                          <p className="text-xs text-gray-400 truncate">
                            {c.listingId?.pickupAddress?.city}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-[150px]">
                          <p className="text-gray-700 truncate">
                            {c.ngoId?.organizationName || c.ngoId?.name || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-[140px]">
                          {c.volunteerId ? (
                            <p className="text-gray-700 truncate">{c.volunteerId.name}</p>
                          ) : (
                            <span className="text-gray-400 text-xs">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-500 text-center">
                          {c.actualBeneficiaries ?? c.estimatedBeneficiaries ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                          {format(new Date(c.createdAt), "dd MMM yyyy")}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5 flex-wrap">
                            {/* Assign volunteer — only on confirmed with no volunteer */}
                            {c.status === "confirmed" && !c.volunteerId && (
                              <Button
                                size="xs"
                                onClick={() => openAssignModal(c._id)}
                              >
                                <UserPlusIcon className="w-3.5 h-3.5 mr-1" />
                                Assign
                              </Button>
                            )}

                            {/* Cancel — pending or confirmed only */}
                            {["pending", "confirmed"].includes(c.status) && (
                              <Button
                                size="xs"
                                variant="danger"
                                onClick={() => setCancelModal({ open: true, claimId: c._id })}
                              >
                                <XCircleIcon className="w-3.5 h-3.5 mr-1" />
                                Cancel
                              </Button>
                            )}

                            {/* Rejection Details Button */}
                            {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(c.status) && (
                              <button
                                type="button"
                                onClick={() => setRejectionModal({ open: true, claim: c })}
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#A64D45] hover:bg-[#1E4631] text-white transition-all cursor-pointer shadow-xs"
                              >
                                Rejection Details
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Stacked Cards */}
              <div className="lg:hidden divide-y divide-gray-100">
                {claims.map((c) => (
                  <div key={c._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-gray-900 truncate">
                          {c.listingId?.title || "—"}
                        </p>
                        {c.listingId?.pickupAddress?.city && (
                          <p className="text-xs text-gray-500 mt-0.5">
                            📍 {c.listingId.pickupAddress.city}
                          </p>
                        )}
                      </div>
                      <StatusBadge status={c.status} />
                    </div>

                    <div className="p-3 bg-gray-50 rounded-xl text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500">Recipient (NGO):</span>
                        <span className="font-medium text-gray-800 truncate max-w-[180px]">
                          {c.ngoId?.organizationName || c.ngoId?.name || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500">Delivery Agent:</span>
                        <span className="font-medium text-gray-800">
                          {c.volunteerId ? c.volunteerId.name : <span className="text-gray-400">Unassigned</span>}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500">Beneficiaries:</span>
                        <span className="font-medium text-gray-800">
                          {c.actualBeneficiaries ?? c.estimatedBeneficiaries ?? "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-200">
                        <span className="text-gray-400">Created:</span>
                        <span className="text-gray-500">
                          {format(new Date(c.createdAt), "dd MMM yyyy")}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      {/* Assign volunteer — only on confirmed with no volunteer */}
                      {c.status === "confirmed" && !c.volunteerId && (
                        <Button
                          size="xs"
                          onClick={() => openAssignModal(c._id)}
                        >
                          <UserPlusIcon className="w-3.5 h-3.5 mr-1" />
                          Assign
                        </Button>
                      )}

                      {/* Cancel — pending or confirmed only */}
                      {["pending", "confirmed"].includes(c.status) && (
                        <Button
                          size="xs"
                          variant="danger"
                          onClick={() => setCancelModal({ open: true, claimId: c._id })}
                        >
                          <XCircleIcon className="w-3.5 h-3.5 mr-1" />
                          Cancel
                        </Button>
                      )}

                      {/* Rejection Details Button */}
                      {["rejected_at_pickup", "ngo_rejected", "rejected"].includes(c.status) && (
                        <button
                          type="button"
                          onClick={() => setRejectionModal({ open: true, claim: c })}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#A64D45] hover:bg-[#1E4631] text-white transition-all cursor-pointer shadow-xs"
                        >
                          Rejection Details
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  onPageChange={goToPage}
                  hasNext={hasNext}
                  hasPrev={hasPrev}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Assign Volunteer Modal */}
      <Modal
        isOpen={assignModal.open}
        onClose={() => setAssignModal({ open: false, claimId: null })}
      title="Assign Delivery Agent"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignModal({ open: false, claimId: null })}>
              Cancel
            </Button>
            <Button onClick={handleAssign} loading={assigning} disabled={!selectedVolunteer}>
              Assign Delivery Agent
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {assignError && (
            <Alert
              type="error"
              message={assignError}
              onDismiss={() => setAssignError("")}
            />
          )}
          <Input
            placeholder="Search volunteers by name..."
            value={volunteerSearch}
            onChange={(e) => setVolunteerSearch(e.target.value)}
            leftIcon={<MagnifyingGlassIcon className="w-4 h-4" />}
          />

          {volunteersLoading ? (
            <p className="text-sm text-gray-400 text-center py-4">Loading delivery agents…</p>
          ) : volunteers.length === 0 ? (
            <Alert type="info" message="No active volunteers found matching your search." />
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2">
              {volunteers.map((v) => (
                <label
                  key={v._id}
                  className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${
                    selectedVolunteer === v._id
                      ? "border-primary-500 bg-primary-50"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="volunteer"
                    value={v._id}
                    checked={selectedVolunteer === v._id}
                    onChange={() => setSelectedVolunteer(v._id)}
                    className="text-primary-600"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">{v.name}</p>
                    <p className="text-xs text-gray-400">{v.phone || v.email}</p>
                    {v.address?.city && (
                      <p className="text-xs text-gray-400">{v.address.city}</p>
                    )}
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Cancel Confirm Modal */}
      <ConfirmModal
        isOpen={cancelModal.open}
        onClose={() => setCancelModal({ open: false, claimId: null })}
        onConfirm={handleCancel}
        title="Cancel Claim"
        message="Are you sure you want to cancel this claim? The listing will become available again."
        confirmLabel="Cancel Claim"
        variant="danger"
        loading={cancelling}
      />

      <RejectionDetailsModal
        isOpen={rejectionModal.open}
        onClose={() => setRejectionModal({ open: false, claim: null })}
        claim={rejectionModal.claim}
      />
    </div>
  );
}
