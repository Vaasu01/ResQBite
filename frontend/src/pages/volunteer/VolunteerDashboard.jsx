import { useEffect, useState, useCallback, useRef } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { Link, useNavigate } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { walletService } from "@services/walletService.js";
import { authService } from "@services/authService.js";
import { StatCard, Card } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { StatusBadge, Badge } from "@components/ui/Badge.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { TaskRouteMap } from "@components/map/TaskRouteMap.jsx";
import { Modal, ConfirmModal } from "@components/ui/Modal.jsx";
import { VolunteerPickupResponsibilityModal } from "@components/volunteer/VolunteerPickupResponsibilityModal.jsx";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import {
  TruckIcon, CheckCircleIcon,
  MapPinIcon, ArrowPathIcon, ArrowRightIcon,
  BuildingOffice2Icon, BanknotesIcon, ClockIcon,
  CalendarIcon, ChartBarIcon,
} from "@heroicons/react/24/outline";
import { calculateHaversineKm, calculateRoadDistanceKm, formatAddress } from "@utils/distanceUtils.js";
import { calculateVolunteerMatchScore } from "@utils/aiMatcher.js";
import { format, formatDistanceToNow } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

export default function VolunteerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [activeTasks, setActiveTasks] = useState([]);
  const [availableTasks, setAvailableTasks] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [radiusKm] = useState(() => {
    const saved = localStorage.getItem("resqbite_volunteer_radius");
    return saved ? parseInt(saved, 10) : 18;
  });
  const [acceptingId, setAcceptingId] = useState(null);
  const [assignModal, setAssignModal] = useState({ open: false, claimId: null });
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [pageError, setPageError] = useState("");

  const { coords, getLocation } = useGeolocation();

  // Active coordinates (GPS -> User Profile -> Default Mysuru/India)
  const activeCoords = coords || (user?.location?.coordinates?.length === 2 && (user.location.coordinates[0] !== 0 || user.location.coordinates[1] !== 0)
    ? { lat: user.location.coordinates[1], lng: user.location.coordinates[0] }
    : DEFAULT_MAP_CENTER);

  const activeCoordsRef = useRef(activeCoords);
  useEffect(() => {
    activeCoordsRef.current = activeCoords;
  }, [activeCoords]);

  const hasLoadedRef = useRef(false);

  const fetchData = useCallback(async (silent = false) => {
    const isInitial = !hasLoadedRef.current;
    if (!silent && isInitial) {
      setLoading(true);
      setPageError("");
    }
    const currentCoords = activeCoordsRef.current || DEFAULT_MAP_CENTER;
    try {
      const [sRes, allClaimsRes, openTasksRes, tRes] = await Promise.all([
        claimService.getVolunteerStats(),
        claimService.getAll({ limit: 10, sort: "createdAt:desc" }),
        claimService.getOpenTasks({ lat: currentCoords.lat, lng: currentCoords.lng, radius: 18 }),
        walletService.getTransactions({ limit: 100 }),
      ]);

      setStats(sRes.data.data);
      setTransactions(tRes.data.data || []);

      const allClaims = allClaimsRes.data.data || [];
      const ongoing = allClaims.filter((c) => ["assigned", "picked_up"].includes(c.status));
      setActiveTasks(ongoing);

      const rawOpen = openTasksRes.data.data || [];
      // Calculate Total Trip Distance = dist1 (Volunteer -> Pickup) + dist2 (Pickup -> NGO Drop-off)
      const processedOpen = rawOpen
        .map((t) => {
          const pickupCoords = t.listing?.location?.coordinates;
          const pickupLat = pickupCoords?.[1];
          const pickupLng = pickupCoords?.[0];

          const ngoCoords = t.ngo?.location?.coordinates;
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

      setAvailableTasks(processedOpen);
      hasLoadedRef.current = true;
    } catch {
      if (isInitial) setPageError("Failed to load dashboard data.");
    } finally {
      if (isInitial) setLoading(false);
    }
  }, [radiusKm]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      fetchData(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // If GPS coordinates become available or change significantly (>1km), refresh tasks silently
  const prevCoordsRef = useRef(null);
  useEffect(() => {
    if (!coords?.lat || !coords?.lng) return;
    if (!prevCoordsRef.current) {
      prevCoordsRef.current = coords;
      if (hasLoadedRef.current) {
        fetchData(true);
      }
    } else {
      const movedKm = calculateRoadDistanceKm(
        prevCoordsRef.current.lat,
        prevCoordsRef.current.lng,
        coords.lat,
        coords.lng
      );
      if (movedKm > 1.0) {
        prevCoordsRef.current = coords;
        if (hasLoadedRef.current) {
          fetchData(true);
        }
      }
    }
  }, [coords, fetchData]);

  const lastUpdateRef = useRef(0);

  // Broadcast volunteer driver's live GPS coordinates to backend database so NGO and Donor map views update live in real-time
  useEffect(() => {
    if (!coords?.lat || !coords?.lng) return;
    const now = Date.now();
    if (now - lastUpdateRef.current < 10000) return;
    lastUpdateRef.current = now;

    authService.updateProfile({
      location: {
        type: "Point",
        coordinates: [coords.lng, coords.lat],
      },
    }).catch(() => {});
  }, [coords?.lat, coords?.lng]);

  // Compute 15-day daily earnings breakdown
  const history15Days = Array.from({ length: 15 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);

    const dayTxs = transactions.filter((t) => {
      const tDate = new Date(t.createdAt);
      tDate.setHours(0, 0, 0, 0);
      return tDate.getTime() === d.getTime();
    });

    const dayAmount = dayTxs.reduce((sum, t) => sum + (t.amount || 0), 0);
    const dayCount = dayTxs.length;

    return {
      date: d,
      dateFormatted: format(d, "dd MMM yyyy"),
      dayOfWeek: format(d, "EEE"),
      isToday: i === 0,
      deliveriesCount: dayCount,
      amount: dayAmount,
      txs: dayTxs,
    };
  });

  const todayEarnings = history15Days[0]?.amount || 0;
  const total15DaysEarned = history15Days.reduce((acc, curr) => acc + curr.amount, 0);

  const handleAcceptTask = async () => {
    if (!assignModal.claimId) return;
    setAcceptingId(assignModal.claimId);
    setPageError("");
    try {
      await claimService.selfAssign(assignModal.claimId);
      setAssignModal({ open: false, claimId: null });
      navigate(`/volunteer/tasks/${assignModal.claimId}`);
    } catch (err) {
      setAssignModal({ open: false, claimId: null });
      setPageError(err.response?.data?.message || "Failed to accept task.");
    } finally {
      setAcceptingId(null);
    }
  };

  if (loading) return <DashboardSkeleton statCount={3} showCharts={false} showTable />;

  const total = stats?.totalAssigned || 0;
  const done = stats?.totalDelivered || 0;
  const rate = total > 0 ? Math.round((done / total) * 100) : 0;

  // Primary active task for route map
  const activeTask = activeTasks.length > 0 ? activeTasks[0] : null;
  const listing = activeTask?.listingId;
  const ngo = activeTask?.ngoId;
  const donor = listing?.donorId;

  const pickupData = listing?.location?.coordinates?.length === 2
    ? {
        lat: listing.location.coordinates[1],
        lng: listing.location.coordinates[0],
        name: donor?.organizationName || donor?.name || "Donor Pickup",
        address: formatAddress(listing?.pickupAddress),
      }
    : null;

  const ngoData = ngo?.location?.coordinates?.length === 2 && (ngo.location.coordinates[0] !== 0 || ngo.location.coordinates[1] !== 0)
    ? {
        lat: ngo.location.coordinates[1],
        lng: ngo.location.coordinates[0],
        name: ngo.organizationName || ngo.name || "Recipient Drop-off",
        address: formatAddress(ngo.address) || `${listing?.pickupAddress?.city || "Recipient"} Site`,
      }
    : pickupData
    ? {
        lat: pickupData.lat,
        lng: pickupData.lng,
        name: ngo?.organizationName || ngo?.name || "Recipient Drop-off",
        address: `${listing?.pickupAddress?.city || "Recipient"} Distribution Center`,
      }
    : null;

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl lg:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight leading-tight">
            Welcome, {user?.name}
          </h1>
          <p className="text-sm sm:text-base text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            Thank you for delivering with ResQBite.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap self-start sm:self-auto">
          <Link to="/volunteer/map">
            <button
              type="button"
              className="group relative overflow-hidden rounded-xl border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card hover:bg-[#E5ECE7] hover:border-[#C2D4C8] px-4 py-2 shadow-xs transition-all duration-200 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-[#1F2420] dark:text-dark-text group-hover:text-[#1E4631]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#667052] opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#667052]"></span>
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider">Live Tasks</span>
                <ArrowRightIcon className="w-3.5 h-3.5 text-[#756F67] group-hover:text-[#1E4631] transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>
            </button>
          </Link>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card #1: Total Assigned */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Total Assigned
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <TruckIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {stats?.totalAssigned || 0}
            </div>
          </div>
        </div>

        {/* Card #2: Deliveries Done */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Deliveries Done
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <CheckCircleIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {stats?.totalDelivered || 0}
            </div>
          </div>
        </div>

        {/* Card #3: Today's Earnings + History Button */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-[0_4px_16px_rgba(28,28,27,0.05)] flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#756F67] dark:text-dark-muted uppercase tracking-[0.06em]">
              Today's Earnings
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <BanknotesIcon className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-3 flex items-baseline justify-between flex-wrap gap-2">
            <div>
              <div className="text-2xl sm:text-[28px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
                ₹{todayEarnings.toLocaleString()}
              </div>
            </div>

            <button
              onClick={() => setHistoryModalOpen(true)}
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-dark-card text-[#756F67] hover:bg-[#E5ECE7] hover:text-[#1E4631] hover:border-[#C2D4C8] text-xs font-semibold transition-all border border-[#E8E2D8] shadow-xs cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-[#756F67]" />
              <span>History</span>
            </button>
          </div>
        </div>
      </div>

      {/* Embedded Live Task Route Map — ONLY displayed if an active task is going on */}
      {activeTask && pickupData && (
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
          <div className="p-4 border-b border-[#EEEAE3] dark:border-dark-border flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <MapPinIcon className="w-5 h-5 text-[#173D29]" />
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#1F2420] dark:text-dark-text">
                  Ongoing Delivery Route
                </h2>
                <p className="text-xs text-[#756F67] dark:text-dark-muted">
                  Status: <span className="font-semibold capitalize text-[#1E4631]">{activeTask.status?.replace("_", " ")}</span>
                </p>
              </div>
            </div>
            <Link to={`/volunteer/tasks/${activeTask._id}`}>
              <Button size="xs">Open Task Details →</Button>
            </Link>
          </div>
          <div className="p-3">
            <TaskRouteMap
              pickup={pickupData}
              delivery={ngoData}
              height="300px"
            />
          </div>
        </div>
      )}

      {/* Available Tasks Near You Cards Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#1F2420] dark:text-dark-text">
            Available Tasks
          </h2>
          <Link
            to="/volunteer/tasks"
            className="text-xs font-semibold text-[#1E4631] hover:text-[#173D29] flex items-center gap-1 transition-colors"
          >
            <span>View All</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!availableTasks.length ? (
          <EmptyState
            icon="🍱"
            title="No tasks available"
            description="Open food delivery tasks will appear here as soon as they are assigned."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {availableTasks.slice(0, 3).map((t) => {
              const item = t.listing || {};
              const donorOrg = t.ngo?.organizationName || item.donorId?.organizationName || item.donorId?.name || "Food Donor";
              const isValidDate = item.expiresAt && !isNaN(new Date(item.expiresAt).getTime());

              return (
                <div
                  key={t._id}
                  className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-[0_4px_16px_rgba(28,28,27,0.05)] hover:border-[#173D29]/40 transition-all duration-200 overflow-hidden flex flex-col justify-between group p-5 min-h-[210px]"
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
      </div>

      {/* 15-Day Daily Earnings History Modal */}
      {historyModalOpen && (
        <Modal
          isOpen={historyModalOpen}
          onClose={() => setHistoryModalOpen(false)}
          title="Earnings History"
          size="md"
        >
          <div className="space-y-4">
            <div className="max-h-[400px] overflow-y-auto pr-1 divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {history15Days.map((day) => {
                const hasDeliveries = day.deliveriesCount > 0;

                return (
                  <div
                    key={day.dateFormatted}
                    className={clsx(
                      "py-3 px-3.5 rounded-xl transition-all text-xs my-1",
                      hasDeliveries
                        ? "bg-[#FAF7F2] dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border"
                        : "hover:bg-[#FAF7F2] dark:hover:bg-dark-surface"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">
                            {day.dateFormatted}
                          </span>
                          {day.isToday && (
                            <span className="text-[10px] bg-[#E5ECE7] text-[#1E4631] border border-[#C2D4C8] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
                              Today
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium mt-0.5">
                          {hasDeliveries
                            ? `${day.deliveriesCount} completed ${day.deliveriesCount === 1 ? "delivery" : "deliveries"}`
                            : "No completed deliveries"}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className={clsx("font-bold text-sm", hasDeliveries ? "text-[#667052] dark:text-emerald-400" : "text-[#1F2420] dark:text-dark-text")}>
                          {hasDeliveries ? `+₹${day.amount.toLocaleString()}` : "₹0"}
                        </span>
                      </div>
                    </div>

                    {/* Specific completed delivery details list if available */}
                    {hasDeliveries && day.txs && day.txs.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-[#EEEAE3] dark:border-dark-border space-y-1">
                        {day.txs.map((tx, idx) => (
                          <div key={tx._id || idx} className="flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted">
                            <span className="truncate max-w-[240px] font-medium">
                              • {(tx.description || "").replace(/^Delivery Payout —\s*/i, "").replace(/^Delivery Trip Stipend/i, "Food Delivery") || "Food Delivery"}
                            </span>
                            <span className="font-bold text-[#667052] flex-shrink-0 ml-2">+₹{tx.amount}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-3.5 border-t border-[#EEEAE3] dark:border-dark-border flex items-center justify-between gap-3">
              <div className="text-sm font-medium text-[#1F2420] dark:text-dark-text">
                15-Day Total: <strong className="font-bold text-[#667052] text-base ml-1">₹{total15DaysEarned.toLocaleString()}</strong>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:text-[#1E4631] text-xs font-semibold transition-all shadow-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Mandatory Volunteer Pickup Responsibility Modal */}
      <VolunteerPickupResponsibilityModal
        isOpen={assignModal.open}
        onClose={() => setAssignModal({ open: false, claimId: null })}
        onConfirm={handleAcceptTask}
        loading={acceptingId === assignModal.claimId}
      />
    </div>
  );
}
