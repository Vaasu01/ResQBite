import { useEffect, useState, useCallback } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { useNavigate } from "react-router-dom";
import { mapService } from "@services/mapService.js";
import { listingService } from "@services/listingService.js";
import { FoodMap } from "@components/map/FoodMap.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import { Spinner } from "@components/ui/Spinner.jsx";
import { MapPinIcon } from "@heroicons/react/24/outline";
import { calculateRoadDistanceKm } from "@utils/distanceUtils.js";
import { Alert } from "@components/ui/Alert.jsx";

export default function NgoMapPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [selected, setSelected] = useState(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapCenter, setMapCenter] = useState(null);
  const [error, setError] = useState("");

  const radius = 15; // Strict 15 km radius limit for Recipient

  // Registered NGO Shelter coordinates
  const ngoCoords = user?.location?.coordinates;
  const activeCoords = (Array.isArray(ngoCoords) && ngoCoords.length === 2 && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0))
    ? { lat: ngoCoords[1], lng: ngoCoords[0] }
    : DEFAULT_MAP_CENTER;

  const fetchNearby = useCallback(async (targetLat, targetLng) => {
    const useLat = targetLat ?? activeCoords.lat;
    const useLng = targetLng ?? activeCoords.lng;
    setMapLoading(true);
    try {
      const [mapRes, allRes] = await Promise.all([
        mapService.getListingsForMap({ lat: useLat, lng: useLng, radius: 15 }).catch(() => ({ data: { data: [] } })),
        listingService.getAll({ status: "available", limit: 100 }).catch(() => ({ data: { data: [] } })),
      ]);

      const mapListings = mapRes.data?.data || [];
      const allListings = allRes.data?.data || [];

      // Merge and deduplicate listings by _id
      const listingMap = new Map();
      [...allListings, ...mapListings].forEach((item) => {
        if (item && item._id) {
          listingMap.set(item._id.toString(), {
            ...listingMap.get(item._id.toString()),
            ...item,
          });
        }
      });

      const combined = Array.from(listingMap.values());
      
      // Strict 15 km radius filtering relative to Recipient shelter location
      const availableWithin15km = combined.filter((l) => {
        if (l.status && l.status !== "available") return false;

        const pickupCoords =
          (Array.isArray(l.coordinates) && l.coordinates.length === 2 && l.coordinates) ||
          (Array.isArray(l.location?.coordinates) && l.location.coordinates.length === 2 && l.location.coordinates) ||
          (Array.isArray(l.pickupAddress?.coordinates) && l.pickupAddress.coordinates.length === 2 && l.pickupAddress.coordinates);

        if (pickupCoords) {
          const dist = calculateRoadDistanceKm(useLat, useLng, pickupCoords[1], pickupCoords[0]);
          return dist <= 15;
        }
        return true;
      });

      setListings(availableWithin15km);
    } catch {
      setError("Failed to load nearby listings.");
    } finally {
      setMapLoading(false);
    }
  }, [activeCoords.lat, activeCoords.lng]);

  useEffect(() => {
    setMapCenter([activeCoords.lat, activeCoords.lng]);
    fetchNearby(activeCoords.lat, activeCoords.lng);
  }, [activeCoords.lat, activeCoords.lng, fetchNearby]);

  const handleSelectListing = (l) => {
    if (l._id) {
      navigate(`/ngo/listings/${l._id}`);
    }
  };

  const handleRecenterShelter = () => {
    setMapCenter([activeCoords.lat, activeCoords.lng]);
    setSelected(null);
    fetchNearby(activeCoords.lat, activeCoords.lng);
  };

  return (
    <div className="space-y-4 animate-fade-up max-w-[1200px] mx-auto">
      {error && (
        <Alert
          type="error"
          message={error}
          onDismiss={() => setError("")}
        />
      )}
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight flex items-center gap-2.5">
            <span>Live Listings</span>
            <span className="text-xs bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-text font-semibold px-3 py-1 rounded-full border border-[#C2D4C8] dark:border-dark-border">
              🟢 15 km Radius
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleRecenterShelter}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#E5ECE7] text-[#1E4631] border border-[#C2D4C8] hover:bg-[#173D29] hover:text-white transition-all shadow-xs cursor-pointer"
          >
            <MapPinIcon className="w-4 h-4" />
            <span>Recenter</span>
          </button>
        </div>
      </div>

      {/* Map Container */}
      <div className="w-full">
        <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-2 shadow-xs">
          {mapLoading ? (
            <div className="flex items-center justify-center h-[500px] bg-[#FAF7F2] dark:bg-dark-surface rounded-xl">
              <Spinner size="lg" />
            </div>
          ) : (
            <FoodMap
              listings={listings}
              center={mapCenter || [activeCoords.lat, activeCoords.lng]}
              zoom={13}
              userLocation={activeCoords}
              radiusKm={radius}
              selectedId={selected?._id}
              onListingClick={(l) => handleSelectListing(l)}
              height="500px"
              linkBase="/ngo/listings"
              filterAvailableOnly
            />
          )}
        </div>
      </div>
    </div>
  );
}
