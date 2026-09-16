import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { Card } from "@components/ui/Card.jsx";
import { Badge } from "@components/ui/Badge.jsx";
import { Button } from "@components/ui/Button.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { VolunteerPickupResponsibilityModal } from "@components/volunteer/VolunteerPickupResponsibilityModal.jsx";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import { formatDistanceToNow } from "date-fns";
import { calculateVolunteerMatchScore } from "@utils/aiMatcher.js";
import { calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import clsx from "clsx";
import {
  BuildingOffice2Icon,
  MapPinIcon,
  ClockIcon,
  BanknotesIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { Alert } from "@components/ui/Alert.jsx";

export default function VolunteerTasksPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [assignModal, setAssignModal] = useState({ open: false, claimId: null });
  const [submitting, setSubmitting] = useState(false);

  const { coords, getLocation, isGpsAvailable, loading: geoLoading } = useGeolocation();

  // Active coordinates: strictly current GPS fix, no profile/default fallback
  const activeCoords = isGpsAvailable && coords ? coords : null;

  const activeCoordsRef = useRef(activeCoords);
  useEffect(() => {
    activeCoordsRef.current = activeCoords;
  }, [activeCoords]);

  const hasLoadedRef = useRef(false);

  useEffect(() => {
    getLocation();
  }, [getLocation]);

  const [activeTask, setActiveTask] = useState(null);

  const fetchTasks = useCallback(async (silent = false) => {
    const currentCoords = activeCoordsRef.current;
    if (!currentCoords) {
      setTasks([]);
      setLoading(false);
      return;
    }
    const isInitial = !hasLoadedRef.current;
    if (!silent && isInitial) {
      setLoading(true);
      setPageError("");
    }
    try {
      const [resOpen, resMyClaims] = await Promise.all([
        claimService.getOpenTasks({ lat: currentCoords.lat, lng: currentCoords.lng, radius: 20 }),
        claimService.getAll({ limit: 20 }).catch(() => ({ data: { data: [] } }))
      ]);

      const myClaims = resMyClaims.data?.data || [];
      const ongoing = myClaims.find((c) => ["assigned", "picked_up"].includes(c.status));
      setActiveTask(ongoing || null);

      const rawTasks = resOpen.data?.data || [];
      const scoredTasks = rawTasks
        .map((t) => {
          const pickupCoords = t.listing?.location?.coordinates;
          const pickupLat = pickupCoords?.[1];
          const pickupLng = pickupCoords?.[0];

          const ngoCoords = t.ngo?.location?.coordinates || t.listing?.ngoId?.location?.coordinates;
          const ngoLat = (ngoCoords?.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
            ? ngoCoords[1]
            : pickupLat ? pickupLat : null;
          const ngoLng = (ngoCoords?.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
            ? ngoCoords[0]
            : pickupLng ? pickupLng : null;

          const dist1 = calculateRoadDistanceKm(currentCoords.lat, currentCoords.lng, pickupLat, pickupLng);
          const dist2 = calculateRoadDistanceKm(pickupLat, pickupLng, ngoLat, ngoLng);
          const dist3 = calculateRoadDistanceKm(ngoLat, ngoLng, currentCoords.lat, currentCoords.lng);
          const oneWayKm = Math.round((dist1 + dist2) * 10) / 10;
          const roundTripKm = Math.round((dist1 + dist2 + dist3) * 10) / 10;
          const volScore = calculateVolunteerMatchScore({ ...t, distanceKm: oneWayKm }, currentCoords);

          return {
            ...t,
            dist1,
            dist2,
            dist3,
            totalTripKm: oneWayKm,
            roundTripKm,
            distanceKm: oneWayKm,
            matchPercentage: volScore.matchPercentage,
            isUrgent: volScore.isUrgent,
          };
        })
        .filter((t) => t.totalTripKm < 18)
        .sort((a, b) => {
          if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
          return b.matchPercentage - a.matchPercentage;
        });
      setTasks(scoredTasks);
      hasLoadedRef.current = true;
    } catch {
      if (isInitial) setPageError("Failed to load available tasks.");
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    const interval = setInterval(() => {
      fetchTasks(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchTasks]);

  // When GPS fix arrives or shifts by >1km, refresh tasks silently
  const prevCoordsRef = useRef(null);
  useEffect(() => {
    if (!activeCoords) return;
    if (!prevCoordsRef.current) {
      prevCoordsRef.current = activeCoords;
      fetchTasks(!hasLoadedRef.current ? false : true);
    } else {
      const movedKm = calculateRoadDistanceKm(
        prevCoordsRef.current.lat,
        prevCoordsRef.current.lng,
        activeCoords.lat,
        activeCoords.lng
      );
      if (movedKm > 1.0) {
        prevCoordsRef.current = activeCoords;
        fetchTasks(true);
      }
    }
  }, [activeCoords, fetchTasks]);

  const handleAcceptTask = async () => {
    if (!assignModal.claimId) return;
    if (activeTask) {
      setPageError("You already have an active food delivery task in progress. Complete or deliver your current task before accepting another.");
      setAssignModal({ open: false, claimId: null });
      return;
    }
    setSubmitting(true);
    setPageError("");
    try {
      await claimService.selfAssign(assignModal.claimId);
      setAssignModal({ open: false, claimId: null });
      navigate(`/volunteer/tasks/${assignModal.claimId}`);
    } catch (err) {
      setAssignModal({ open: false, claimId: null });
      setPageError(err.response?.data?.message || "Failed to accept task.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Available Delivery Tasks
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Browse and accept open food delivery tasks near you.
          </p>
        </div>
      </div>

      {activeTask && (
        <div className="p-4 rounded-2xl bg-[#FFF8EE] border border-[#C2D4C8] text-[#1E4631] flex items-center justify-between gap-3 flex-wrap shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="text-base">⚠️</span>
            <span>You currently have an active task in progress. You cannot accept another task until your current task is delivered, rejected, or expired.</span>
          </div>
          <Link
            to={`/volunteer/tasks/${activeTask._id}`}
            className="px-3.5 py-1.5 rounded-xl bg-[#173D29] text-white text-xs font-semibold hover:bg-[#1E4631] transition-all shadow-xs"
          >
            Go to Active Task →
          </Link>
        </div>
      )}

      {geoLoading && !activeCoords ? (
        <PageLoader />
      ) : !activeCoords ? (
        <EmptyState
          icon="📍"
          title="GPS required"
          description="Turn on your device location to view live tasks."
        />
      ) : (loading && !tasks.length) ? (
        <PageLoader />
      ) : !tasks.length ? (
        <EmptyState
          icon="🍱"
          title="No available tasks nearby"
          description="All open claims in your area have been assigned. Please check back soon!"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {tasks.map((t) => {
            const item = t.listing || {};
            const donorOrg = t.ngo?.organizationName || item.donorId?.organizationName || item.donorId?.name || "Food Donor";
            const isValidDate = item.expiresAt && !isNaN(new Date(item.expiresAt).getTime());

            return (
              <div
                key={t._id}
                className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 hover:-translate-y-1 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between group p-5 min-h-[210px] cursor-pointer"
              >
                <div className="flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    {/* Top Row: Category Tag + Portion Badge */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#756F67] dark:text-dark-muted">
                        {item.category?.replace(/_/g, " ") || "Food Item"}
                      </span>
                      {item.quantity && (
                        <span className="font-semibold text-[#1F2420] dark:text-dark-text text-xs">
                          {item.quantity} {item.quantityUnit || "portions"}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1">
                      {item.title || "Surplus Food"}
                    </h3>

                    {/* Donor & Location Info */}
                    <div className="space-y-1.5 text-xs text-[#756F67] dark:text-dark-muted">
                      <div className="flex items-center gap-1.5 font-medium truncate">
                        <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span className="truncate">{donorOrg}</span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPinIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                        <span className="truncate">
                          {item.pickupAddress?.city ? `${item.pickupAddress.city}, ${item.pickupAddress.state}` : "Local Area"}
                        </span>
                      </div>
                      {isValidDate && (
                        <div className="flex items-center gap-1.5 text-[#A98245] font-medium">
                          <ClockIcon className="w-3.5 h-3.5 text-[#A98245] flex-shrink-0" />
                          <span>Expires {formatDistanceToNow(new Date(item.expiresAt), { addSuffix: true })}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer Action Bar */}
                  <div className="pt-3 border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-end gap-2 flex-wrap">
                    <Link
                      to={`/volunteer/tasks/${t._id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all border border-[#E8E2D8] dark:border-dark-border px-3.5 py-1.5 rounded-xl bg-white dark:bg-dark-card cursor-pointer shadow-xs"
                    >
                      <span>Details</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67]" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mandatory Volunteer Pickup Responsibility Modal */}
      <VolunteerPickupResponsibilityModal
        isOpen={assignModal.open}
        onClose={() => setAssignModal({ open: false, claimId: null })}
        onConfirm={handleAcceptTask}
        loading={submitting}
      />
    </div>
  );
}
