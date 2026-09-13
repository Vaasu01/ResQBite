import { useEffect, useState, useCallback, useRef } from "react";
import { GoogleMap, MarkerF } from "@react-google-maps/api";
import { useMap, GOOGLE_MAPS_DARK_STYLE } from "@contexts/MapContext.jsx";
import { mapService } from "@services/mapService.js";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { MapPinIcon, ArrowPathIcon } from "@heroicons/react/24/outline";

export function LocationPickerMap({
  value, // { lat, lng }
  onChange, // ({ lat, lng, address: { street, city, state, pincode }, fullAddress }) => void
  donorName = "Your Pickup Location",
  height = "360px",
}) {
  const { isLoaded, loadError } = useMap();
  const mapRef = useRef(null);

  const defaultCenter = value?.lat && value?.lng ? value : { lat: 20.5937, lng: 78.9629 };
  const [position, setPosition] = useState(value || null);
  const [displayAddress, setDisplayAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hasGps, setHasGps] = useState(Boolean(value?.lat && value?.lng));
  const [geoError, setGeoError] = useState("");
  const [infoOpen, setInfoOpen] = useState(true);

  const isDarkMode = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  const handleLocationChange = useCallback(
    async (coords) => {
      setPosition(coords);
      setLoading(true);

      let geoData = null;

      try {
        const res = await mapService.reverseGeocode(coords.lat, coords.lng);
        const responseData = res?.data?.data || res?.data;
        if (responseData && (responseData.address || responseData.displayName || responseData.display_name)) {
          geoData = responseData;
        }
      } catch (_) {}

      if (!geoData || (!geoData.address && !geoData.displayName && !geoData.display_name)) {
        try {
          const bdcRes = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.lat}&longitude=${coords.lng}&localityLanguage=en`
          );
          if (bdcRes.ok) {
            const bdcData = await bdcRes.json();
            const localityStr = bdcData.locality || bdcData.city || "";
            const cityStr = bdcData.city || bdcData.locality || "";
            const stateStr = bdcData.principalSubdivision || "";
            const postcodeStr = bdcData.postcode || "";

            geoData = {
              displayName: [localityStr, cityStr, stateStr, postcodeStr, bdcData.countryName].filter(Boolean).join(", "),
              address: {
                road: localityStr,
                suburb: localityStr,
                city: cityStr,
                state: stateStr,
                postcode: postcodeStr,
              },
            };
          }
        } catch (_) {}
      }

      const addrObj = geoData?.address || {};
      const fullAddrStr = geoData?.displayName || geoData?.display_name || "";
      const addressParts = fullAddrStr ? fullAddrStr.split(",").map((s) => s.trim()) : [];

      const buildingOrRoad = [addrObj.house_number || addrObj.building, addrObj.road || addrObj.street || addrObj.pedestrian || addrObj.residential]
        .filter(Boolean)
        .join(" ");

      const specificLocality =
        buildingOrRoad ||
        addrObj.suburb ||
        addrObj.neighbourhood ||
        addrObj.locality ||
        addrObj.village ||
        addrObj.hamlet ||
        addrObj.commercial ||
        addrObj.industrial ||
        (addressParts.length > 0 ? addressParts[0] : "");

      const street = specificLocality || (addressParts.length > 0 ? addressParts[0] : "");

      const city =
        addrObj.city ||
        addrObj.town ||
        addrObj.village ||
        addrObj.suburb ||
        addrObj.municipality ||
        addrObj.county ||
        addrObj.state_district ||
        (addressParts.length > 1 ? addressParts[1] : "");

      const state = addrObj.state || (addressParts.length > 2 ? addressParts[addressParts.length - 3] : "");
      const pincode = addrObj.postcode || (addressParts.find((p) => /^\d{6}$/.test(p)) || "");

      const displayStr = fullAddrStr || [street, city, state, pincode].filter(Boolean).join(", ");
      setDisplayAddress(displayStr);

      if (onChange) {
        onChange({
          lat: coords.lat,
          lng: coords.lng,
          address: { street, city, state, pincode },
          fullAddress: displayStr,
        });
      }

      setLoading(false);
    },
    [onChange]
  );

  const handleLocationChangeRef = useRef();
  handleLocationChangeRef.current = handleLocationChange;

  useEffect(() => {
    if (value?.lat && value?.lng) {
      if (!position || position.lat !== value.lat || position.lng !== value.lng) {
        setPosition(value);
      }
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let isMounted = true;
    if (navigator.geolocation) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!isMounted) return;
          const gpsCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (!value?.lat || !value?.lng) {
            handleLocationChangeRef.current?.(gpsCoords);
          }
          setLocating(false);
          setHasGps(true);
        },
        () => {
          if (!isMounted) return;
          setLocating(false);
          setHasGps(Boolean(value?.lat && value?.lng));
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 15000 }
      );
    } else {
      setHasGps(Boolean(value?.lat && value?.lng));
    }

    return () => {
      isMounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setHasGps(false);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        handleLocationChange(coords);
        setLocating(false);
        setHasGps(true);
      },
      () => {
        setLocating(false);
        setHasGps(Boolean(position?.lat || (value?.lat && value?.lng)));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }
    );
  };

  const onMapClick = useCallback((e) => {
    if (e.latLng) {
      handleLocationChange({ lat: e.latLng.lat(), lng: e.latLng.lng() });
    }
  }, [handleLocationChange]);

  const onMarkerDragEnd = useCallback((e) => {
    if (e.latLng) {
      handleLocationChange({ lat: e.latLng.lat(), lng: e.latLng.lng() });
    }
  }, [handleLocationChange]);

  if (loadError) {
    return (
      <div className="bg-red-50 text-red-700 p-4 rounded-xl text-xs border border-red-200">
        Error loading Google Maps. Please check your API key.
      </div>
    );
  }

  const validHeight = (typeof height === "string" && /^\d+(?:px|rem|vh|%)$|^calc\(.+\)$/.test(height.trim()))
    ? height.trim()
    : "280px";

  return (
    <ErrorBoundary>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted mb-1 flex-wrap gap-2">
          <span className="font-medium text-[#1F2420] dark:text-dark-text flex items-center gap-1">
            <MapPinIcon className="w-4 h-4 text-[#173D29]" />
            Click or drag marker on map to set pickup location:
          </span>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4631] hover:text-[#173D29] bg-[#E5ECE7] px-3 py-1.5 rounded-xl border border-[#C2D4C8] transition-all disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {locating ? (
              <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MapPinIcon className="w-3.5 h-3.5" />
            )}
            {locating ? "Locating…" : "Use My Location"}
          </button>
        </div>

        {/* Google Map Container */}
        <div
          style={{ height: validHeight, minHeight: "260px" }}
          className="w-full min-h-[260px] h-[260px] sm:h-[300px] rounded-xl overflow-hidden border border-[#E8E2D8] dark:border-dark-border shadow-xs relative z-0"
        >
          {locating && !position?.lat && !value?.lat ? (
            <div className="w-full h-full bg-[#FAF7F2] dark:bg-dark-surface flex flex-col items-center justify-center p-6 text-center">
              <div className="text-3xl sm:text-4xl mb-2 select-none">🛰️</div>
              <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                Acquiring location...
              </h3>
              <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm leading-relaxed font-medium">
                Detecting your current location to display the map.
              </p>
            </div>
          ) : !hasGps && !position?.lat && !value?.lat ? (
            <div className="w-full h-full bg-[#FAF7F2] dark:bg-dark-surface flex flex-col items-center justify-center p-6 text-center">
              <div className="text-3xl sm:text-4xl mb-2 select-none">📍</div>
              <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text mb-1">
                GPS required
              </h3>
              <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm leading-relaxed mb-4 font-medium">
                Turn on your device location to view the map.
              </p>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <MapPinIcon className="w-4 h-4" />
                <span>Turn on GPS</span>
              </button>
            </div>
          ) : !isLoaded ? (
            <div className="w-full h-full bg-[#FAF7F2] dark:bg-dark-surface flex items-center justify-center text-xs text-[#756F67]">
              <ArrowPathIcon className="w-5 h-5 animate-spin mr-2 text-[#173D29]" /> Loading Google Maps…
            </div>
          ) : (
            <GoogleMap
              mapContainerStyle={{ width: "100%", height: "100%", minHeight: "260px" }}
              center={position || defaultCenter}
              zoom={position ? 15 : 12}
              onClick={onMapClick}
              onLoad={(map) => { mapRef.current = map; }}
              options={{
                styles: isDarkMode ? GOOGLE_MAPS_DARK_STYLE : [],
                fullscreenControl: false,
                streetViewControl: false,
                mapTypeControl: false,
                gestureHandling: "greedy",
              }}
            >
              {position && position.lat && position.lng && (
                <MarkerF
                  position={position}
                  draggable={true}
                  onDragEnd={onMarkerDragEnd}
                />
              )}
            </GoogleMap>
          )}
        </div>

        {hasGps && position && (
          <div className="bg-[#FAF7F2] dark:bg-dark-surface border border-[#E8E2D8] dark:border-dark-border rounded-xl px-3.5 py-2 text-xs text-[#1F2420] dark:text-dark-text flex items-center justify-between flex-wrap gap-2">
            <span className="truncate">
              📍 Pin set at: <strong className="font-semibold text-[#1E4631]">{displayAddress || `${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`}</strong>
            </span>
            <span className="text-[11px] font-mono text-[#756F67] dark:text-dark-muted flex-shrink-0">
              {position.lat.toFixed(4)}, {position.lng.toFixed(4)}
            </span>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}

export default LocationPickerMap;
