import { useEffect, useState, useRef, useCallback } from "react";
import { claimService } from "@services/claimService.js";
import { useAuth } from "@contexts/AuthContext.jsx";

/**
 * Shared delivery tracking hook across all role views (Volunteer, Donor, NGO, Admin).
 * 
 * Functions:
 * 1. For active volunteer: Watches device GPS via navigator.geolocation.watchPosition
 *    and sends updates via PATCH /api/v1/claims/:id/location.
 * 2. For all roles: Periodically fetches live location updates while delivery is active.
 * 3. Never modifies fixed totalTripDistance or stipendAmount.
 */
export function useDeliveryTracking(claim, onClaimUpdate) {
  const { user } = useAuth();
  const [deviceGps, setDeviceGps] = useState(null);
  const [isDeviceGpsAvailable, setIsDeviceGpsAvailable] = useState(false);
  const [persistedLocation, setPersistedLocation] = useState(null);
  const watchIdRef = useRef(null);
  const lastSentCoordsRef = useRef({ lat: null, lng: null, time: 0 });

  const claimId = claim?._id;
  const isVolunteer = user?.role === "volunteer";
  const isAssignedToUser = claim?.volunteerId?._id
    ? claim.volunteerId._id === user?._id
    : claim?.volunteerId === user?._id;
  const isActiveStatus = ["assigned", "picked_up"].includes(claim?.status);

  // Extract latest persisted location from claim object if available
  useEffect(() => {
    const loc = claim?.currentVolunteerLocation || claim?.initialVolunteerLocation;
    if (loc && typeof loc.lat === "number" && typeof loc.lng === "number") {
      setPersistedLocation({ lat: loc.lat, lng: loc.lng, heading: loc.heading || 0 });
    } else {
      setPersistedLocation(null);
    }
  }, [
    claim?.currentVolunteerLocation?.lat,
    claim?.currentVolunteerLocation?.lng,
    claim?.initialVolunteerLocation?.lat,
    claim?.initialVolunteerLocation?.lng,
  ]);

  // 1. Volunteer device GPS Watching
  useEffect(() => {
    if (!isVolunteer || !isAssignedToUser || !isActiveStatus || !claimId) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setDeviceGps(null);
      setIsDeviceGpsAvailable(false);
      return;
    }

    if (!navigator.geolocation) {
      setDeviceGps(null);
      setIsDeviceGpsAvailable(false);
      return;
    }

    const handleSuccess = async (position) => {
      const { latitude: lat, longitude: lng, heading } = position.coords;
      const now = Date.now();
      const last = lastSentCoordsRef.current;

      // Update fresh device GPS immediately
      setDeviceGps({ lat, lng, heading: heading || 0 });
      setIsDeviceGpsAvailable(true);

      // Throttle backend updates: send only if moved > 5 meters or > 4 seconds elapsed
      const distMeters = Math.hypot((lat - (last.lat || lat)) * 111000, (lng - (last.lng || lng)) * 111000);
      if (last.lat === null || distMeters > 5 || now - last.time > 4000) {
        lastSentCoordsRef.current = { lat, lng, time: now };
        try {
          await claimService.updateLocation(claimId, { lat, lng, heading: heading || 0 });
        } catch (_) {}
      }
    };

    const handleError = () => {
      // Clear stale device GPS so it is never treated as a current GPS fix
      setDeviceGps(null);
      setIsDeviceGpsAvailable(false);
    };

    watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 2000,
    });

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [claimId, isVolunteer, isAssignedToUser, isActiveStatus]);

  // Keep onClaimUpdate in a ref so pollLocation's callback identity stays stable
  // even when the parent passes an inline arrow function.
  const onClaimUpdateRef = useRef(onClaimUpdate);
  useEffect(() => { onClaimUpdateRef.current = onClaimUpdate; }, [onClaimUpdate]);

  // 2. Real-Time Poll / Sync for viewers (Donor, NGO, Admin, Volunteer)
  const pollLocation = useCallback(async () => {
    if (!claimId || !isActiveStatus) return;
    try {
      const res = await claimService.getById(claimId);
      const updatedClaim = res.data?.data;
      if (updatedClaim) {
        const freshLoc = updatedClaim.currentVolunteerLocation;
        if (freshLoc && typeof freshLoc.lat === "number" && typeof freshLoc.lng === "number") {
          setPersistedLocation({ lat: freshLoc.lat, lng: freshLoc.lng, heading: freshLoc.heading || 0 });
        }
        if (onClaimUpdateRef.current) onClaimUpdateRef.current(updatedClaim);
      }
    } catch (_) {}
  }, [claimId, isActiveStatus]);

  useEffect(() => {
    if (!isActiveStatus || !claimId) return;

    const interval = setInterval(() => {
      pollLocation();
    }, 3500);

    return () => clearInterval(interval);
  }, [isActiveStatus, claimId, pollLocation]);

  // STRICT PRECEDENCE:
  // 1. CURRENT GPS LOCATION (when fresh device GPS fix exists and GPS is active)
  // 2. LAST SUCCESSFULLY PERSISTED VOLUNTEER LOCATION (when GPS is unavailable or remote viewer)
  // 3. NULL
  const liveLocation = (() => {
    if (isVolunteer && isAssignedToUser) {
      if (isDeviceGpsAvailable && deviceGps && typeof deviceGps.lat === "number" && typeof deviceGps.lng === "number") {
        return deviceGps;
      }
      if (persistedLocation && typeof persistedLocation.lat === "number" && typeof persistedLocation.lng === "number") {
        return persistedLocation;
      }
      return null;
    }
    // Remote viewers (Donor, NGO, Admin)
    if (persistedLocation && typeof persistedLocation.lat === "number" && typeof persistedLocation.lng === "number") {
      return persistedLocation;
    }
    return null;
  })();

  return {
    liveLocation,
    deviceGps,
    persistedLocation,
    isDeviceGpsAvailable,
    totalTripDistance: claim?.totalTripDistance || claim?.distanceKm,
    stipendAmount: claim?.stipendAmount,
    isTracking: isActiveStatus,
  };
}
