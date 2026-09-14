import { useEffect, useState, useCallback } from "react";
import { adminService } from "@services/adminService.js";
import { listingService } from "@services/listingService.js";
import { Button } from "@components/ui/Button.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Select } from "@components/ui/Select.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useDebounce } from "@hooks/useDebounce.js";
import { format, formatDistanceToNow } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";

export default function AdminListingsPage() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [deleteModal, setDeleteModal] = useState({ open: false, id: null });
  const [deleting, setDeleting] = useState(false);
  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(20);
  const debouncedSearch = useDebounce(search, 400);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const res = await adminService.getAllListings({
        page, limit, search: debouncedSearch, status: statusFilter, category: categoryFilter,
      });
      setListings(res.data.data);
      setTotal(res.data.meta.total);
    } catch {
      setPageError("Failed to load listings.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, statusFilter, categoryFilter]);

  useEffect(() => { fetchListings(); }, [fetchListings]);

  const handleDelete = async () => {
    setDeleting(true);
    setPageError("");
    try {
      await listingService.delete(deleteModal.id);
      setDeleteModal({ open: false, id: null });
      fetchListings();
    } catch (err) {
      setDeleteModal({ open: false, id: null });
      setPageError(err.response?.data?.message || "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Food Listings</h1>
        <span className="text-sm text-gray-500">{total} total</span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <Input
          placeholder="Search title..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); goToPage(1); }}
          leftIcon={<MagnifyingGlassIcon className="w-4 h-4" />}
          className="w-full sm:w-64"
        />
        <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); goToPage(1); }} className="w-full sm:w-40" placeholder="All Statuses">
          <option value="available">Available</option>
          <option value="claimed">Claimed</option>
          <option value="picked_up">Picked Up</option>
          <option value="delivered">Delivered</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </Select>
        <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); goToPage(1); }} className="w-full sm:w-40" placeholder="All Categories">
          <option value="cooked_meal">Cooked Meal</option>
          <option value="bakery">Bakery</option>
          <option value="produce">Produce</option>
          <option value="dairy">Dairy</option>
          <option value="raw_ingredients">Raw Ingredients</option>
          <option value="packaged">Packaged</option>
          <option value="beverages">Beverages</option>
        </Select>
      </div>

      {loading ? <PageLoader /> : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-card overflow-hidden">
          {!listings.length ? (
            <EmptyState icon="📋" title="No listings found" />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {["Title", "Category", "Qty", "Status", "Expires", "Donor", "Actions"].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {listings.map((l) => (
                      <tr key={l._id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900 max-w-[200px] truncate">{l.title}</td>
                        <td className="px-4 py-3 text-gray-500 capitalize">{l.category?.replace("_", " ")}</td>
                        <td className="px-4 py-3 text-gray-500">{l.quantity} {l.quantityUnit}</td>
                        <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {l.expiresAt ? formatDistanceToNow(new Date(l.expiresAt), { addSuffix: true }) : "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500 max-w-[140px] truncate">
                          {l.donorId?.organizationName || l.donorId?.name || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() => setDeleteModal({ open: true, id: l._id })}
                            disabled={["claimed", "assigned", "picked_up"].includes(l.status)}
                          >
                            Delete
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Stacked Cards */}
              <div className="lg:hidden divide-y divide-gray-100">
                {listings.map((l) => (
                  <div key={l._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-gray-900 truncate">{l.title}</p>
                        <p className="text-xs text-gray-500 capitalize mt-0.5">{l.category?.replace("_", " ")}</p>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>

                    <div className="p-3 bg-gray-50 rounded-xl text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500">Quantity:</span>
                        <span className="font-medium text-gray-800">{l.quantity} {l.quantityUnit}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500">Donor:</span>
                        <span className="font-medium text-gray-800 truncate max-w-[180px]">
                          {l.donorId?.organizationName || l.donorId?.name || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-200">
                        <span className="text-gray-400">Expires:</span>
                        <span className="text-gray-500">
                          {l.expiresAt ? formatDistanceToNow(new Date(l.expiresAt), { addSuffix: true }) : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-1">
                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => setDeleteModal({ open: true, id: l._id })}
                        disabled={["claimed", "assigned", "picked_up"].includes(l.status)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} hasNext={hasNext} hasPrev={hasPrev} />
              )}
            </>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={deleteModal.open}
        onClose={() => setDeleteModal({ open: false, id: null })}
        onConfirm={handleDelete}
        title="Delete Listing"
        message="Are you sure you want to delete this listing? This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
