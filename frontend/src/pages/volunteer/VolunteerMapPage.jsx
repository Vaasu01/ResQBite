import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { claimService } from "@services/claimService.js";
import { FoodMap } from "@components/map/FoodMap.jsx";
import { Button } from "@components/ui/Button.jsx";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { useGeolocation } from "@hooks/useGeolocation.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import { calculateHaversineKm, calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import { MapPinIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { Alert } from "@components/ui/Alert.jsx";

export default function VolunteerMapPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const radiusKm = 20; // Fixed 20 km total trip distance (Volunteer -> Pickup + Pickup -> Drop)

  const [selectedTask, setSelectedTask] = useState(null);
  const [assignModal, setAssignModal] = useState({ open: false, claimId: null });
  const [mapCenter, setMapCenter] = useState(null);

  const { coords, loading: geoLoading, getLocation, isGpsAvailable } = useGeolocation();

  // Active coordinates: strictly current GPS fix, no profile/default fallback
  const activeCoords = isGpsAvailable && coords ? coords : null;

  // Auto-locate GPS position on mount
  useEffect(() => {
    getLocation();
  }, [getLocation]);

  const fetchTasks = useCallback(async (targetLat, targetLng) => {
    const useLat = targetLat ?? activeCoords?.lat;
    const useLng = targetLng ?? activeCoords?.lng;
    if (!useLat || !useLng) {
      setTasks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setPageError("");
    try {
      const res = await claimService.getOpenTasks({
        lat: useLat,
        lng: useLng,
        radius: 20, // Fetch tasks within max 20 km from backend
      });
      const rawData = res.data.data || [];
      setTasks(rawData);
    } catch {
      setPageError("Failed to load nearby tasks.");
    } finally {
      setLoading(false);
    }
  }, [activeCoords?.lat, activeCoords?.lng]);

  // When GPS coords arrive or change, immediately update map center & refetch nearby tasks
  useEffect(() => {
    if (activeCoords) {
      setMapCenter([activeCoords.lat, activeCoords.lng]);
      fetchTasks(activeCoords.lat, activeCoords.lng);
    } else {
      setTasks([]);
      setLoading(false);
    }
  }, [activeCoords, fetchTasks]);

  const handleSelectListing = (listing) => {
    if (listing._id) {
      navigate(`/volunteer/tasks/${listing._id}`);
    }
  };

  const handleTurnOnGps = () => {
    getLocation();
  };

  const handleLocateMe = () => {
    getLocation();
    if (coords) {
      setMapCenter([coords.lat, coords.lng]);
    }
    setSelectedTask(null);
  };

  const handleAcceptTask = async () => {
    if (!assignModal.claimId) return;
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

  // Distance Logic: dist1 (Volunteer -> Pickup) + dist2 (Pickup -> NGO) + dist3 (NGO -> Volunteer) <= 18 km round trip
  const mapListings = !activeCoords ? [] : tasks
    .map((t) => {
      const pickupCoords = t.listing?.location?.coordinates;
      const pickupLat = pickupCoords?.[1];
      const pickupLng = pickupCoords?.[0];

      const ngoCoords = t.ngo?.location?.coordinates || t.listing?.ngoId?.location?.coordinates;
      const ngoLat = (ngoCoords?.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
        ? ngoCoords[1]
        : pickupLat;
      const ngoLng = (ngoCoords?.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
        ? ngoCoords[0]
        : pickupLng;

      const dist1 = calculateRoadDistanceKm(activeCoords.lat, activeCoords.lng, pickupLat, pickupLng);
      const dist2 = calculateRoadDistanceKm(pickupLat, pickupLng, ngoLat, ngoLng);
      const dist3 = calculateRoadDistanceKm(ngoLat, ngoLng, activeCoords.lat, activeCoords.lng);
      const oneWayKm = Math.round((dist1 + dist2) * 10) / 10;
      const roundTripKm = Math.round((dist1 + dist2 + dist3) * 10) / 10;

      return {
        ...t.listing,
        _id: t._id, // claim ID for acceptance
        donorName: t.listing?.donorId?.organizationName || t.listing?.donorId?.name || "Hotel Pickup",
        ngoName: t.ngo?.organizationName || t.ngo?.name || "Recipient",
        dist1,
        dist2,
        dist3,
        totalTripKm: oneWayKm,
        roundTripKm,
        distanceKm: oneWayKm,
        status: "available",
      };
    })
    .filter((l) => l.location?.coordinates && l.totalTripKm <= radiusKm)
    .sort((a, b) => a.totalTripKm - b.totalTripKm);

  return (
    <div className="space-y-4 animate-fade-up max-w-[1200px] mx-auto">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight flex items-center gap-2.5">
            <span>Live Tasks</span>
            <span className="text-xs bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-text font-semibold px-3 py-1 rounded-full border border-[#C2D4C8] dark:border-dark-border">
              🟢 Live Pickup Hotspots
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={geoLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#E5ECE7] text-[#1E4631] border border-[#C2D4C8] hover:bg-[#173D29] hover:text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {geoLoading ? (
              <ArrowPathIcon className="w-4 h-4 animate-spin" />
            ) : (
              <MapPinIcon className="w-4 h-4" />
            )}
            <span>{geoLoading ? "Locating…" : "Locate Me"}</span>
          </button>
        </div>
      </div>

      {/* Full Width Map Container */}
      <div className="w-full">
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-2 shadow-xs min-h-[400px]">
          {!activeCoords ? (
            <div className="flex flex-col items-center justify-center p-8 min-h-[400px] text-center">
              <div className="text-4xl sm:text-5xl mb-3 select-none">📍</div>
              <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                GPS required
              </h3>
              <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm leading-relaxed font-medium">
                Turn on your device location to view live tasks.
              </p>
            </div>
          ) : (
            <FoodMap
              listings={mapListings}
              center={mapCenter || [activeCoords.lat, activeCoords.lng]}
              zoom={12.5}
              userLocation={activeCoords}
              radiusKm={radiusKm}
              height="calc(100vh - 180px)"
              selectedId={selectedTask?._id}
              onListingClick={(l) => handleSelectListing(l)}
              onAcceptTask={(l) => setAssignModal({ open: true, claimId: l._id })}
              filterAvailableOnly={false}
            />
          )}
        </div>
      </div>

      {/* Accept Task Confirmation Modal */}
      <ConfirmModal
        isOpen={assignModal.open}
        onClose={() => setAssignModal({ open: false, claimId: null })}
        onConfirm={handleAcceptTask}
        title="Accept Delivery Task"
        message="Accept this delivery task? You will pick up the food from the donor and deliver it to the recipient shelter."
        confirmText="Accept Task"
        confirmVariant="primary"
        loading={submitting}
      />
    </div>
  );
}
