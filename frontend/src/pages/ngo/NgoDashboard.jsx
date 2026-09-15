import { useEffect, useState, useCallback } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { Link } from "react-router-dom";
import { listingService } from "@services/listingService.js";
import { claimService } from "@services/claimService.js";
import { StatCard } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { EmptyState, PageErrorState } from "@components/ui/EmptyState.jsx";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { ListingCard } from "@components/listings/ListingCard.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { calculateHaversineKm, calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import { calculateNgoMatchScore } from "@utils/aiMatcher.js";
import {
  ClipboardDocumentListIcon, DocumentCheckIcon,
  TruckIcon, ArrowRightIcon, MapPinIcon, CalendarIcon, ClockIcon,
} from "@heroicons/react/24/outline";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { formatDistanceToNow } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";

export default function NgoDashboard() {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Registered NGO Shelter coordinates (taken during registration)
  const ngoCoords = user?.location?.coordinates;
  const activeCoords = (Array.isArray(ngoCoords) && ngoCoords.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
    ? { lat: ngoCoords[1], lng: ngoCoords[0] }
    : DEFAULT_MAP_CENTER;

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, cRes] = await Promise.all([
        listingService.getAll({ status: "available", limit: 100 }),
        claimService.getAll({ limit: 100 }),
      ]);

      const openListings = listRes.data?.data || [];
      const sortedListings = openListings.map((l) => {
        const coords = l.location?.coordinates;
        const distanceKm = coords && coords.length === 2
          ? calculateRoadDistanceKm(activeCoords.lat, activeCoords.lng, coords[1], coords[0])
          : 0;
        const matchInfo = calculateNgoMatchScore(
          { ...l, distanceKm },
          activeCoords,
          user?.beneficiaryCapacity || 0
        );
        return { ...l, distanceKm, matchPercentage: matchInfo.matchPercentage, isUrgent: matchInfo.isUrgent };
      }).sort((a, b) => {
        if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
        return b.matchPercentage - a.matchPercentage;
      });

      setListings(sortedListings);
      setClaims(cRes.data?.data || []);
    } catch {
      setError("Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [activeCoords.lat, activeCoords.lng]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  if (loading) return <DashboardSkeleton statCount={3} showCharts={false} showTable={false} />;
  if (error && !listings.length && !claims.length) return <PageErrorState title={error} onRetry={fetchDashboardData} />;

  const todayStr = new Date().toDateString();
  const claimedToday = claims.filter((c) => c.createdAt && new Date(c.createdAt).toDateString() === todayStr).length;

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {error && (
        <Alert
          type="error"
          message={error}
          onDismiss={() => setError("")}
        />
      )}
      {/* Header with Featured Live Listings Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl lg:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight leading-tight">
            Welcome, {user?.organizationName || user?.name}
          </h1>
          <p className="text-sm sm:text-base text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Browse available food listings and claim them.
          </p>
        </div>

        {/* Featured Live Food Listings Command Button */}
        <Link to="/ngo/map" className="self-start sm:self-auto">
          <button
            type="button"
            className="group relative overflow-hidden rounded-xl border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card hover:bg-[#E5ECE7] hover:border-[#C2D4C8] px-4 py-2 shadow-xs transition-all duration-200 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-[#1F2420] dark:text-dark-text group-hover:text-[#1E4631]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#667052] opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#667052]"></span>
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider">Live Listings</span>
              <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67] group-hover:text-[#1E4631] transition-transform duration-200 group-hover:translate-x-0.5" />
            </div>
          </button>
        </Link>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card #1: Available Listings */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Available Listings
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <ClipboardDocumentListIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {listings.length}
            </div>
          </div>
        </div>

        {/* Card #2: Total Claims */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Total Claims
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <DocumentCheckIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {claims.length}
            </div>
          </div>
        </div>

        {/* Card #3: Claimed Today */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Claimed Today
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <CalendarIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {claimedToday}
            </div>
          </div>
        </div>
      </div>

      {/* Available Food Listings */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#1F2420] dark:text-dark-text">Available Food Listings</h2>

          <Link to="/ngo/listings" className="text-xs font-semibold text-[#1E4631] hover:text-[#173D29] transition-colors">
            View All →
          </Link>
        </div>

        {!listings.length ? (
          <div className="py-6">
            <EmptyState
              icon="🍱"
              title="No food listings available"
              description="Active food donations from nearby donors will appear here as soon as they are posted."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {listings.slice(0, 6).map((l) => (
              <ListingCard key={l._id} listing={l} linkBase="/ngo/listings" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
