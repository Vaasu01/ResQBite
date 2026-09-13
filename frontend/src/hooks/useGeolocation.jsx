import { useState, useCallback, useEffect } from "react";

export const useGeolocation = (watch = true) => {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isGpsAvailable, setIsGpsAvailable] = useState(false);

  const handleSuccess = useCallback((pos) => {
    setCoords({
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
    });
    setIsGpsAvailable(true);
    setError(null);
    setLoading(false);
  }, []);

  const handleError = useCallback((err) => {
    setError(err.message);
    setCoords(null);
    setIsGpsAvailable(false);
    setLoading(false);
  }, []);

  const fetchLocation = useCallback(() => {
    if (!navigator.geolocation) {
      const errMsg = "Geolocation is not supported by your browser.";
      setError(errMsg);
      setCoords(null);
      setIsGpsAvailable(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (err) => handleError(err),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }
    );
  }, [handleSuccess, handleError]);

  // Automatic sensing & continuous watchPosition tracking
  useEffect(() => {
    if (!navigator.geolocation) return;

    fetchLocation(false);

    let watchId = null;
    if (watch) {
      watchId = navigator.geolocation.watchPosition(
        handleSuccess,
        (err) => handleError(err, false),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 1000 }
      );
    }

    return () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [watch, fetchLocation, handleSuccess, handleError]);

  // Listen to browser permission state changes if supported
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let permObj = null;
    const handlePermissionChange = () => {
      if (permObj.state === "granted") {
        fetchLocation(false);
      } else if (permObj.state === "denied") {
        setIsGpsAvailable(false);
        setCoords(null);
      }
    };

    navigator.permissions.query({ name: "geolocation" }).then((perm) => {
      permObj = perm;
      perm.addEventListener("change", handlePermissionChange);
    }).catch(() => {});

    return () => {
      if (permObj) {
        permObj.removeEventListener("change", handlePermissionChange);
      }
    };
  }, [fetchLocation]);

  const getLocation = useCallback(() => {
    fetchLocation();
  }, [fetchLocation]);

  return { coords, error, loading, getLocation, isGpsAvailable };
};
