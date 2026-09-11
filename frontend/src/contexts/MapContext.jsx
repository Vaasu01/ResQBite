import { createContext, useContext, useState, useCallback, useMemo } from "react";
import { useJsApiLoader } from "@react-google-maps/api";

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const DEFAULT_LAT = parseFloat(import.meta.env.VITE_MAP_DEFAULT_LAT || "20.5937");
const DEFAULT_LNG = parseFloat(import.meta.env.VITE_MAP_DEFAULT_LNG || "78.9629");
const DEFAULT_ZOOM = parseInt(import.meta.env.VITE_MAP_DEFAULT_ZOOM || "5", 10);

const LIBRARIES = ["places", "geometry"];

export const GOOGLE_MAPS_DARK_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#d59563" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#d59563" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#263c3f" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#6b9a76" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#38414e" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#212a37" }],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#9ca5b3" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#746855" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#1f2835" }],
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [{ color: "#f3d19c" }],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#2f3948" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#d59563" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#17263c" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#515c6d" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.stroke",
    stylers: [{ color: "#17263c" }],
  },
];

const MapContext = createContext(null);

export const MapProvider = ({ children }) => {
  const [userLocation, setUserLocation] = useState(null);
  const [mapCenter, setMapCenter] = useState({ lat: DEFAULT_LAT, lng: DEFAULT_LNG });
  const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM);

  const { isLoaded: loaderIsLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    libraries: LIBRARIES,
  });

  const isLoaded = typeof window !== "undefined" && Boolean(window.google?.maps) ? true : loaderIsLoaded;

  const requestUserLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(coords);
          setMapCenter(coords);
          setMapZoom(13);
          resolve(coords);
        },
        (err) => reject(err),
        { timeout: 10000, maximumAge: 300_000 }
      );
    });
  }, []);

  const value = useMemo(
    () => ({
      isLoaded,
      loadError,
      userLocation,
      mapCenter,
      mapZoom,
      requestUserLocation,
      setMapCenter,
      setMapZoom,
      googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    }),
    [isLoaded, loadError, userLocation, mapCenter, mapZoom, requestUserLocation]
  );

  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
};

export const useMap = () => {
  const ctx = useContext(MapContext);
  if (!ctx) {
    return {
      isLoaded: typeof window !== "undefined" && Boolean(window.google?.maps),
      loadError: null,
      userLocation: null,
      mapCenter: { lat: DEFAULT_LAT, lng: DEFAULT_LNG },
      mapZoom: DEFAULT_ZOOM,
      requestUserLocation: () => Promise.resolve(null),
      setMapCenter: () => {},
      setMapZoom: () => {},
      googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    };
  }
  return ctx;
};
