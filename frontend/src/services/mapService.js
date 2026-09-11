import apiClient from "./apiClient.js";

export const mapService = {
  getListingsForMap: (params) => apiClient.get("/map/listings", { params }),
  geocode: (address) => apiClient.get("/map/geocode", { params: { address } }),
  reverseGeocode: (lat, lng) => apiClient.get("/map/reverse-geocode", { params: { lat, lng } }),
  getDistance: (fromLat, fromLng, toLat, toLng) =>
    apiClient.get("/map/distance", { params: { fromLat, fromLng, toLat, toLng } }),
  getNearbyVolunteers: (lat, lng, radius) =>
    apiClient.get("/map/volunteers/nearby", { params: { lat, lng, radius } }),
};
