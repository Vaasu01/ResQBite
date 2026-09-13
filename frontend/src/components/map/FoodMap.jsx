import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { GoogleMap, MarkerF, CircleF, InfoWindowF } from "@react-google-maps/api";
import { useMap, GOOGLE_MAPS_DARK_STYLE } from "@contexts/MapContext.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { calculateRoadDistanceKm } from "@utils/distanceUtils.js";

const Legend = ({ showLegend }) => {
  if (!showLegend) return null;
  const items = [
    { color: "#16a34a", label: "Open Pickup Task" },
    { color: "#2563eb", label: "Your Location" },
    { color: "#8b5cf6", label: "NGO Drop-off Shelter" },
  ];
  return (
    <div className="absolute bottom-2 right-2 sm:bottom-6 sm:right-3 z-10 bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md rounded-xl shadow-lg border border-gray-200 dark:border-dark-border p-2 sm:p-3 space-y-1 sm:space-y-1.5 text-[10px] sm:text-xs max-w-[140px] sm:max-w-[190px]">
      <p className="font-bold text-gray-800 dark:text-dark-text mb-0.5 sm:mb-1">Live Map Legend</p>
      {items.map(({ color, label }) => (
        <div key={label} className="flex items-center gap-1.5 sm:gap-2">
          <div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full flex-shrink-0" style={{ background: color }} />
          <span className="text-gray-600 dark:text-dark-muted font-medium truncate">{label}</span>
        </div>
      ))}
    </div>
  );
};

function NativeFoodMap({
  listings = [],
  extraMarkers = [],
  center,
  zoom = 13,
  userLocation,
  radiusKm = 25,
  onListingClick,
  onAcceptTask,
  height = "500px",
  selectedId,
  showLegend = false,
  linkBase = "/volunteer/tasks",
  filterAvailableOnly = true,
}) {
  // Responsive height: smaller on mobile
  const mapHeight = typeof height === 'string' && height.includes('px') 
    ? height 
    : '400px';
  const { isLoaded, loadError } = useMap();
  const [mapRef, setMapRef] = useState(null);
  const [activeWindowId, setActiveWindowId] = useState(null);
  const hasFittedRef = useRef(false);
  const userInteractedRef = useRef(false);

  const isDarkMode = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  // Process raw listings, extract valid coordinates, and filter by radiusKm
  const processedListings = useMemo(() => {
    if (!Array.isArray(listings)) return [];
    return listings
      .map((l) => {
        if (!l) return null;
        let lat = l.lat ?? l.latitude;
        let lng = l.lng ?? l.longitude;

        const coordsArr =
          (Array.isArray(l.coordinates) && l.coordinates.length === 2 && l.coordinates) ||
          (Array.isArray(l.location?.coordinates) && l.location.coordinates.length === 2 && l.location.coordinates) ||
          (Array.isArray(l.pickupLocation?.coordinates) && l.pickupLocation.coordinates.length === 2 && l.pickupLocation.coordinates) ||
          (Array.isArray(l.pickupAddress?.coordinates) && l.pickupAddress.coordinates.length === 2 && l.pickupAddress.coordinates) ||
          (Array.isArray(l.donorId?.location?.coordinates) && l.donorId.location.coordinates.length === 2 && l.donorId.location.coordinates);

        if ((lat == null || lng == null) && coordsArr) {
          lng = coordsArr[0];
          lat = coordsArr[1];
        }

        if ((lat == null || lng == null) && l.pickupAddress?.lat != null) {
          lat = l.pickupAddress.lat;
          lng = l.pickupAddress.lng;
        }

        if (lat == null || lng == null || isNaN(Number(lat)) || isNaN(Number(lng)) || (Number(lat) === 0 && Number(lng) === 0)) return null;

        const mapPos = { lat: Number(lat), lng: Number(lng) };

        // Filter out markers exceeding the strict radius (e.g. 15 km) from userLocation
        if (radiusKm && radiusKm > 0 && userLocation?.lat != null && userLocation?.lng != null) {
          const dist = calculateRoadDistanceKm(userLocation.lat, userLocation.lng, mapPos.lat, mapPos.lng);
          if (dist > radiusKm) return null;
        }

        return {
          ...l,
          mapPos,
        };
      })
      .filter(Boolean);
  }, [listings, radiusKm, userLocation?.lat, userLocation?.lng]);

  // Determine initial map center safely
  const initialCenterRef = useRef(null);
  const mapCenter = useMemo(() => {
    if (Array.isArray(center) && center.length === 2 && center[0] && center[1]) {
      return { lat: Number(center[0]), lng: Number(center[1]) };
    }
    if (center?.lat && center?.lng) {
      return { lat: Number(center.lat), lng: Number(center.lng) };
    }
    if (initialCenterRef.current) {
      return initialCenterRef.current;
    }
    if (userLocation?.lat && userLocation?.lng) {
      initialCenterRef.current = { lat: Number(userLocation.lat), lng: Number(userLocation.lng) };
      return initialCenterRef.current;
    }
    if (processedListings.length > 0 && processedListings[0].mapPos) {
      return processedListings[0].mapPos;
    }
    return { lat: 20.5937, lng: 78.9629 };
  }, [center, processedListings]);

  const handleMarkerClick = useCallback((listing) => {
    setActiveWindowId(listing._id);
    if (onListingClick) {
      onListingClick(listing);
    }
  }, [onListingClick]);

  // Auto-recenter and fit bounds over all markers and the radius circle
  const fitMapToBounds = useCallback((mapInstance) => {
    const targetMap = mapInstance || mapRef;
    if (!targetMap || typeof window === "undefined" || !window.google?.maps) return;
    const bounds = new window.google.maps.LatLngBounds();

    let count = 0;
    const centerLat = userLocation?.lat != null ? Number(userLocation.lat) : mapCenter?.lat;
    const centerLng = userLocation?.lng != null ? Number(userLocation.lng) : mapCenter?.lng;

    if (centerLat != null && centerLng != null && !isNaN(centerLat) && !isNaN(centerLng)) {
      bounds.extend({ lat: centerLat, lng: centerLng });
      count++;

      // Include cardinal boundary points for radiusKm to perfectly frame the circle
      if (radiusKm && radiusKm > 0) {
        const radLat = radiusKm / 111;
        const radLng = radiusKm / (111 * Math.cos((centerLat * Math.PI) / 180) || 1);
        bounds.extend({ lat: centerLat + radLat, lng: centerLng });
        bounds.extend({ lat: centerLat - radLat, lng: centerLng });
        bounds.extend({ lat: centerLat, lng: centerLng + radLng });
        bounds.extend({ lat: centerLat, lng: centerLng - radLng });
        count += 4;
      }
    }

    extraMarkers.forEach((m) => {
      if (m?.lat && m?.lng) { bounds.extend({ lat: Number(m.lat), lng: Number(m.lng) }); count++; }
    });
    processedListings.forEach((l) => {
      if (l?.mapPos) { bounds.extend(l.mapPos); count++; }
    });

    if (count > 0) {
      targetMap.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });
      hasFittedRef.current = true;
    }
  }, [mapRef, userLocation?.lat, userLocation?.lng, mapCenter?.lat, mapCenter?.lng, radiusKm, extraMarkers, processedListings]);

  const handleMapLoad = useCallback((map) => {
    setMapRef(map);
    if (!hasFittedRef.current) {
      fitMapToBounds(map);
    }
    if (typeof window !== "undefined" && window.google?.maps?.event) {
      window.google.maps.event.trigger(map, "resize");
    }
  }, [fitMapToBounds]);

  // Only auto-fit bounds on initial mount or when listings first load, NOT on every live GPS tick
  const prevListingsCountRef = useRef(0);
  useEffect(() => {
    if (!mapRef || userInteractedRef.current) return;
    const currentCount = processedListings.length;
    if (!hasFittedRef.current || (prevListingsCountRef.current === 0 && currentCount > 0)) {
      fitMapToBounds(mapRef);
      prevListingsCountRef.current = currentCount;
    }
  }, [mapRef, processedListings.length, fitMapToBounds]);

  if (loadError) {
    return (
      <div className="bg-red-50 text-red-700 p-4 rounded-xl text-xs border border-red-200">
        Error loading Google Maps. Please check your API key.
      </div>
    );
  }

  const validHeight = (typeof height === "string" && /^\d+(?:px|rem|vh|%)$|^calc\(.+\)$/.test(height.trim()))
    ? height.trim()
    : undefined;

  return (
    <div
      style={{ ...(validHeight ? { height: validHeight } : {}), width: "100%", position: "relative" }}
      className="w-full min-h-[250px] h-[250px] sm:h-[350px] md:h-[500px] rounded-2xl overflow-hidden border border-[#E8E2D8] dark:border-dark-border shadow-xs z-0"
    >
      {!isLoaded ? (
        <div className="w-full h-full bg-gray-100 dark:bg-dark-surface flex items-center justify-center text-xs text-gray-500">
          <ArrowPathIcon className="w-5 h-5 animate-spin mr-2" /> Loading Google Maps…
        </div>
      ) : (
        <GoogleMap
          mapContainerStyle={{ width: "100%", height: "100%" }}
          center={mapCenter}
          zoom={zoom}
          onLoad={handleMapLoad}
          onDragStart={() => { userInteractedRef.current = true; }}
          options={{
            styles: isDarkMode ? GOOGLE_MAPS_DARK_STYLE : [],
            fullscreenControl: false,
            streetViewControl: false,
            mapTypeControl: false,
            gestureHandling: "greedy",
          }}
        >
          {/* User live location dot */}
          {userLocation?.lat && userLocation?.lng && (
            <>
              <MarkerF
                position={{ lat: Number(userLocation.lat), lng: Number(userLocation.lng) }}
                icon={{
                  path: window.google?.maps?.SymbolPath?.CIRCLE || 0,
                  scale: 8,
                  fillColor: "#2563eb",
                  fillOpacity: 1,
                  strokeColor: "#ffffff",
                  strokeWeight: 3,
                }}
              />
              {radiusKm && (
                <CircleF
                  center={{ lat: Number(userLocation.lat), lng: Number(userLocation.lng) }}
                  radius={radiusKm * 1000}
                  options={{
                    fillColor: "#3b82f6",
                    fillOpacity: 0.04,
                    strokeColor: "#2563eb",
                    strokeOpacity: 0.8,
                    strokeWeight: 1.5,
                  }}
                />
              )}
            </>
          )}

          {/* Extra NGO Shelter Markers */}
          {extraMarkers.map((m, idx) => (
            m.lat && m.lng ? (
              <MarkerF
                key={idx}
                position={{ lat: Number(m.lat), lng: Number(m.lng) }}
                icon={{
                  path: window.google?.maps?.SymbolPath?.CIRCLE || 0,
                  scale: 9,
                  fillColor: "#8b5cf6",
                  fillOpacity: 1,
                  strokeColor: "#ffffff",
                  strokeWeight: 3,
                }}
              />
            ) : null
          ))}

          {/* Food Donation Green Markers */}
          {processedListings.map((listing) => (
            listing.mapPos && listing.mapPos.lat && listing.mapPos.lng && (
              <MarkerF
                key={listing._id}
                position={listing.mapPos}
                onClick={() => handleMarkerClick(listing)}
                icon={{
                  path: window.google?.maps?.SymbolPath?.CIRCLE || 0,
                  scale: selectedId === listing._id ? 11 : 9,
                  fillColor: "#16a34a",
                  fillOpacity: 1,
                  strokeColor: "#ffffff",
                  strokeWeight: 3,
                }}
              >
                {activeWindowId === listing._id && listing.mapPos && (
                  <InfoWindowF position={listing.mapPos} onCloseClick={() => setActiveWindowId(null)}>
                    <div className="text-xs space-y-1 p-1 text-gray-900 max-w-[200px]">
                      <div className="font-bold text-sm text-emerald-800">{listing.title}</div>
                      <div className="text-gray-600 font-medium">{listing.quantity} {listing.quantityUnit}</div>
                      {listing.pickupAddress?.street && (
                        <div className="text-gray-500">{listing.pickupAddress.street}, {listing.pickupAddress.city}</div>
                      )}
                      {onAcceptTask && (
                        <button
                          type="button"
                          onClick={() => onAcceptTask(listing)}
                          className="mt-2 w-full bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold py-1.5 px-3 rounded-xl text-xs transition-colors cursor-pointer"
                        >
                          Accept Task
                        </button>
                      )}
                    </div>
                  </InfoWindowF>
                )}
              </MarkerF>
            )
          ))}
        </GoogleMap>
      )}
      <Legend showLegend={showLegend} />
    </div>
  );
}

export const FoodMap = (props) => (
  <ErrorBoundary>
    <NativeFoodMap {...props} />
  </ErrorBoundary>
);
