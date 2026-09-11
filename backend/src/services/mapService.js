import { foodListingRepository, userRepository } from "../repositories/index.js";
import { haversineDistance } from "../utils/priorityScore.js";
import { AppError } from "../utils/AppError.js";

/**
 * MapService — geospatial queries for map views.
 * Uses OpenStreetMap-compatible coordinates (WGS84).
 * No external API calls — all geo math is computed server-side with Haversine.
 */
export const mapService = {
  /**
   * Get food listings within a radius for the map view.
   * Returns listings with distance from the requester's location.
   */
  getListingsForMap: async ({ lat, lng, radiusKm = 10, filters = {} }) => {
    if (!lat || !lng) throw AppError.badRequest("Latitude and longitude are required.");

    const coordinates = [parseFloat(lng), parseFloat(lat)]; // GeoJSON: [lng, lat]
    const listings = await foodListingRepository.findNearby(
      coordinates,
      radiusKm * 1000,
      filters
    );

    return listings.map((l) => ({
      _id: l._id,
      title: l.title,
      category: l.category,
      quantity: l.quantity,
      quantityUnit: l.quantityUnit,
      expiresAt: l.expiresAt,
      status: l.status,
      isVegetarian: l.isVegetarian,
      isVegan: l.isVegan,
      coordinates: l.location?.coordinates, // [lng, lat]
      distanceKm: l.distanceKm,
      pickupAddress: l.pickupAddress,
      priorityScore: l.priorityScore,
      images: l.images?.slice(0, 1), // Just the first image for map marker
    }));
  },

  /**
   * Geocode an address string using Nominatim (OpenStreetMap) REST API.
   * Returns { lat, lng, displayName } or null if not found.
   *
   * Note: In production, consider self-hosting Nominatim or using a cached layer
   * to respect Nominatim's usage policy (max 1 req/sec).
   */
  geocodeAddress: async (addressString) => {
    if (!addressString?.trim()) throw AppError.badRequest("Address is required.");

    try {
      const encoded = encodeURIComponent(addressString);
      const url = `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1`;

      const response = await fetch(url, {
        headers: {
          "User-Agent": "RescueBite/1.0 (food-rescue-platform; contact@rescuebite.org)",
          "Accept-Language": "en",
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`);

      const results = await response.json();
      if (!results.length) return null;

      const { lat, lon, display_name } = results[0];
      return {
        lat: parseFloat(lat),
        lng: parseFloat(lon),
        displayName: display_name,
      };
    } catch (error) {
      // Geocoding failure is non-critical; return null rather than crash
      return null;
    }
  },

  /**
   * Reverse geocode coordinates to an address.
   */
  reverseGeocode: async (lat, lng) => {
    if (!lat || !lng) throw AppError.badRequest("Coordinates are required.");

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`;
      const response = await fetch(url, {
        headers: {
          "User-Agent": "RescueBite-App/1.0 (Food Rescue Platform; contact@rescuebite.org)",
          "Accept-Language": "en",
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) return null;

      const data = await response.json();
      return {
        displayName: data.display_name,
        address: data.address || {},
      };
    } catch (_) {
      return null;
    }
  },

  /**
   * Calculate driving/walking distance between two points.
   * Currently uses Haversine (straight-line). In production you can
   * swap this for an OSRM routing call.
   */
  getDistance: (from, to) => {
    const dist = haversineDistance(
      [from.lat, from.lng],
      [to.lat, to.lng]
    );
    return { distanceKm: parseFloat(dist.toFixed(2)) };
  },

  /**
   * Get nearby volunteers for a given claim's pickup location.
   * Used by admin/NGO for suggesting volunteers.
   */
  getNearbyVolunteers: async (lat, lng, radiusKm = 5) => {
    const coordinates = [parseFloat(lng), parseFloat(lat)];
    return userRepository.findNearby(coordinates, radiusKm * 1000, "volunteer");
  },
};
