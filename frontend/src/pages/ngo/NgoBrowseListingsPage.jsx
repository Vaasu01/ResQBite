import { useEffect, useState, useCallback } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { Link } from "react-router-dom";
import { mapService } from "@services/mapService.js";
import { claimService } from "@services/claimService.js";
import { ListingCard } from "@components/listings/ListingCard.jsx";
import { ListingFilters } from "@components/listings/ListingFilters.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Textarea } from "@components/ui/Textarea.jsx";
import { usePagination } from "@hooks/usePagination.js";
import { useAuth } from "@contexts/AuthContext.jsx";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { calculateHaversineKm, calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import { Badge } from "@components/ui/Badge.jsx";
import { MapPinIcon, ClockIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Alert } from "@components/ui/Alert.jsx";

const claimSchema = z.object({
  estimatedBeneficiaries: z.coerce.number().int().min(1, "Enter at least 1"),
  ngoNote: z.string().max(500).optional(),
});

export default function NgoBrowseListingsPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [claimError, setClaimError] = useState("");
  const [filters, setFilters] = useState({});
  const [claimModal, setClaimModal] = useState({ open: false, listing: null });
  const [agreedDisclaimer, setAgreedDisclaimer] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const { page, limit, total, setTotal, goToPage, totalPages, hasNext, hasPrev, reset } = usePagination(12);

  // Registered NGO Shelter coordinates (taken during registration)
  const ngoCoords = user?.location?.coordinates;
  const activeCoords = (Array.isArray(ngoCoords) && ngoCoords.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
    ? { lat: ngoCoords[1], lng: ngoCoords[0] }
    : DEFAULT_MAP_CENTER;

  const { register, handleSubmit, reset: resetForm, formState: { errors } } = useForm({
    resolver: zodResolver(claimSchema),
  });

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const mapRes = await mapService.getListingsForMap({
        lat: activeCoords.lat,
        lng: activeCoords.lng,
        radius: 15,
      });

      const rawListings = mapRes.data.data || [];

      // Strict 15 km filtering & distance calculation
      let nearby15km = rawListings
        .filter((l) => !l.status || l.status === "available")
        .map((l) => {
          const pickupCoords = l.coordinates || l.location?.coordinates;
          let dist = 0;
          if (pickupCoords && pickupCoords.length === 2) {
            dist = calculateRoadDistanceKm(activeCoords.lat, activeCoords.lng, pickupCoords[1], pickupCoords[0]);
          }
          return { ...l, distanceKm: dist };
        })
        .filter((l) => l.distanceKm <= 15);

      // Client-side filtering
      if (filters.category) {
        nearby15km = nearby15km.filter((l) => l.category === filters.category);
      }
      if (filters.city) {
        nearby15km = nearby15km.filter((l) => l.pickupAddress?.city?.toLowerCase().includes(filters.city.toLowerCase()));
      }
      if (filters.dietary === "vegetarian") {
        nearby15km = nearby15km.filter((l) => l.isVegetarian === true && !l.isVegan);
      } else if (filters.dietary === "non_vegetarian") {
        nearby15km = nearby15km.filter((l) => !l.isVegetarian && !l.isVegan && !l.isHalal);
      } else if (filters.dietary === "vegan") {
        nearby15km = nearby15km.filter((l) => l.isVegan === true);
      } else if (filters.dietary === "halal") {
        nearby15km = nearby15km.filter((l) => l.isHalal === true);
      }

      nearby15km.sort((a, b) => a.distanceKm - b.distanceKm);

      setListings(nearby15km);
      setTotal(nearby15km.length);
    } catch {
      setPageError("Failed to load listings.");
    } finally {
      setLoading(false);
    }
  }, [activeCoords.lat, activeCoords.lng, filters, setTotal]);

  useEffect(() => { fetchListings(); }, [fetchListings]);

  const handleFilter = (f) => { setFilters(f); reset(); };

  const openClaimModal = (listing) => {
    setClaimModal({ open: true, listing });
    setAgreedDisclaimer(false);
    setClaimError("");
    resetForm();
  };

  const submitClaim = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!agreedDisclaimer || claiming) return;
    setClaiming(true);
    setClaimError("");
    try {
      await claimService.submit({
        listingId: claimModal.listing._id,
        estimatedBeneficiaries: claimModal.listing?.quantity || 10,
      });
      setClaimModal({ open: false, listing: null });
      fetchListings();
    } catch (err) {
      const msg = err.response?.data?.message;
      const errs = err.response?.data?.errors;
      if (Array.isArray(errs) && errs.length > 0) {
        setClaimError(errs.join(" • "));
      } else {
        setClaimError(msg || "Claim failed.");
      }
    } finally {
      setClaiming(false);
    }
  };

  if (!listings.length && pageError && !loading) {
    return (
      <PageErrorState
        title={pageError}
        onRetry={() => {
          setPageError("");
          setLoading(true);
          fetchListings();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Browse Available Food
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Explore surplus meals donated by local food providers within 15 km.
          </p>
        </div>
      </div>

      <ListingFilters onFilter={handleFilter} loading={loading} />

      {loading ? <PageLoader /> : !listings.length ? (
        <div className="py-8">
          <EmptyState
            icon="🍱"
            title="No food listings available"
            description="Active food donations from nearby donors will appear here as soon as they are posted."
          />
        </div>
      ) : (
        <>
          <p className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">{total} listing{total !== 1 ? "s" : ""} found</p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {listings.map((l) => (
              <ListingCard
                key={l._id}
                listing={l}
                linkBase="/ngo/listings"
                actions={
                  <div className="flex items-center justify-end w-full">
                    <Link
                      to={`/ngo/listings/${l._id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all px-3 py-1.5 rounded-xl cursor-pointer shadow-xs"
                    >
                      <span>Details</span>
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                }
              />
            ))}
          </div>
          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} hasNext={hasNext} hasPrev={hasPrev} />
          )}
        </>
      )}

      {/* Claim modal */}
      <Modal
        isOpen={claimModal.open}
        onClose={() => setClaimModal({ open: false, listing: null })}
        title={`Claim: ${claimModal.listing?.title}`}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setClaimModal({ open: false, listing: null })}
              className="px-4 py-2 text-xs font-semibold text-[#1F2420] dark:text-dark-text bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              form="claim-form"
              type="submit"
              disabled={!agreedDisclaimer || claiming}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#173D29] hover:bg-[#1E4631] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all cursor-pointer shadow-xs"
            >
              {claiming ? "Claiming..." : "Claim"}
            </button>
          </>
        }
      >
        <form id="claim-form" onSubmit={submitClaim} className="space-y-4" noValidate>
          {claimError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
              {claimError}
            </div>
          )}
          {/* Mandatory Food Safety Disclaimer */}
          <div className="bg-[#E5ECE7]/60 dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border rounded-xl p-4 space-y-2.5 text-xs text-[#1F2420] dark:text-dark-text">
            <h4 className="font-serif font-bold flex items-center gap-1.5 text-sm text-[#1E4631] dark:text-dark-text">
              <span>⚠️</span> Food Safety Disclaimer
            </h4>
            <p className="leading-relaxed text-[#756F67] dark:text-dark-muted">
              ResQBite is a platform that connects food donors, NGOs, and volunteers to reduce food waste. ResQBite does not inspect, certify, or guarantee the quality, freshness, safety, hygiene, or suitability of any donated food.
            </p>
            <p className="font-semibold text-[#1F2420] dark:text-dark-text pt-1">
              By claiming this donation, your organization confirms that:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-1 leading-relaxed text-[#756F67] dark:text-dark-muted">
              <li>You will inspect the food upon delivery before accepting it.</li>
              <li>You accept full responsibility for determining whether the food is safe for consumption.</li>
              <li>You understand that ResQBite, the donor, and the volunteer are not liable for food rejected due to quality concerns after inspection.</li>
              <li>If the food appears spoiled, contaminated, tampered with, or unsafe, you will reject the donation.</li>
            </ul>
            <label className="flex items-start gap-2.5 pt-2 cursor-pointer group border-t border-[#C2D4C8] dark:border-dark-border">
              <input
                type="checkbox"
                checked={agreedDisclaimer}
                onChange={(e) => setAgreedDisclaimer(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#E8E2D8] accent-[#173D29] focus:ring-[#173D29] flex-shrink-0 cursor-pointer"
              />
              <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text group-hover:text-[#1E4631] transition-colors">
                I have read and agree to the Food Safety Disclaimer.
              </span>
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
