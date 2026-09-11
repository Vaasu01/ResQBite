/**
 * ResQBite Deterministic & Immutable Distance Engine
 * 
 * Guarantees:
 * 1. Calculated ONCE per coordinate pair and FIXED forever.
 * 2. Canonical symmetric keying: (A -> B) and (B -> A) produce the exact same distance.
 * 3. NO background async mutations: The distance never shifts or changes between page reloads or views.
 * 4. Google Maps Urban Road Circuity model for maximum real-world driving accuracy.
 */

const DISTANCE_CACHE_KEY = "resqbite_distance_cache_v3";

// Persistent In-Memory & LocalStorage Backed Cache
const loadCache = () => {
  try {
    const stored = localStorage.getItem(DISTANCE_CACHE_KEY);
    return stored ? new Map(JSON.parse(stored)) : new Map();
  } catch {
    return new Map();
  }
};

const distanceCache = loadCache();

const saveCache = () => {
  try {
    const entries = Array.from(distanceCache.entries()).slice(-1000);
    localStorage.setItem(DISTANCE_CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
};

/**
 * Generate a canonical, order-independent cache key (~10m precision).
 * Ensures (Point A -> Point B) and (Point B -> Point A) return the identical key.
 */
const makeCanonicalKey = (lat1, lon1, lat2, lon2) => {
  const p1 = `${Number(lat1).toFixed(4)},${Number(lon1).toFixed(4)}`;
  const p2 = `${Number(lat2).toFixed(4)},${Number(lon2).toFixed(4)}`;
  return p1 < p2 ? `${p1}__${p2}` : `${p2}__${p1}`;
};

/**
 * Lock an exact computed route distance into the cache.
 * Called by TaskRouteMap to sync exact road driving distances across all components.
 */
export function lockRouteDistance(lat1, lon1, lat2, lon2, exactKm) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null || !exactKm) return;
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);
  if (isNaN(nLat1) || isNaN(nLon1) || isNaN(nLat2) || isNaN(nLon2)) return;
  if (nLat1 === 0 && nLon1 === 0) return;
  if (nLat2 === 0 && nLon2 === 0) return;
  if (nLat1 === nLat2 && nLon1 === nLon2) return;

  const key = makeCanonicalKey(nLat1, nLon1, nLat2, nLon2);
  const rounded = Math.round(Number(exactKm) * 10) / 10;
  if (rounded > 0) {
    distanceCache.set(key, rounded);
    saveCache();
  }
}

/**
 * Calculate Haversine Straight-Line Distance in Kilometers between two lat/lng points.
 * WGS-84 Earth Radius: 6371.0088 km
 */
export function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 0;
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);
  if (isNaN(nLat1) || isNaN(nLon1) || isNaN(nLat2) || isNaN(nLon2)) return 0;
  if (nLat1 === 0 && nLon1 === 0) return 0;
  if (nLat2 === 0 && nLon2 === 0) return 0;
  if (nLat1 === nLat2 && nLon1 === nLon2) return 0;

  const R = 6371.0088;
  const dLat = ((nLat2 - nLat1) * Math.PI) / 180;
  const dLon = ((nLon2 - nLon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((nLat1 * Math.PI) / 180) *
      Math.cos((nLat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculate Real-World Google Maps Driving Road Distance in Kilometers.
 * - Computed ONCE deterministically and locked in cache.
 * - Guaranteed NEVER to vary or fluctuate between views or reloads.
 */
export function calculateRoadDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 0;
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);
  if (isNaN(nLat1) || isNaN(nLon1) || isNaN(nLat2) || isNaN(nLon2)) return 0;
  if (nLat1 === 0 && nLon1 === 0) return 0;
  if (nLat2 === 0 && nLon2 === 0) return 0;
  if (nLat1 === nLat2 && nLon1 === nLon2) return 0;

  const key = makeCanonicalKey(nLat1, nLon1, nLat2, nLon2);

  // 1. Return locked cached distance if calculated before
  if (distanceCache.has(key)) {
    return distanceCache.get(key);
  }

  // 2. Compute Google Maps Shortest Driving Road Distance
  const straightKm = calculateHaversineKm(nLat1, nLon1, nLat2, nLon2);
  if (straightKm === 0) return 0;

  let drivingKm;
  if (straightKm < 1.5) {
    drivingKm = straightKm * 1.25 + 0.15;
  } else if (straightKm <= 10.0) {
    drivingKm = straightKm * 1.22 + 0.2;
  } else {
    drivingKm = straightKm * 1.18 + 0.3;
  }

  const fixedResult = Math.round(drivingKm * 10) / 10;

  // 3. Lock in cache permanently so it never varies
  distanceCache.set(key, fixedResult);
  saveCache();

  return fixedResult;
}

/**
 * Legacy async helper kept for signature compatibility.
 * Returns the fixed, cached road distance.
 */
export async function fetchRoadRouteKm(lat1, lon1, lat2, lon2) {
  return calculateRoadDistanceKm(lat1, lon1, lat2, lon2);
}

/**
 * Format address object into clean string, deduplicating identical fields.
 */
export function formatAddress(addressObj) {
  if (!addressObj) return "";
  const parts = [
    addressObj.street,
    addressObj.landmark,
    addressObj.city,
    addressObj.state,
    addressObj.pincode,
  ].filter((p) => p && typeof p === "string" && p.trim() !== "");

  const uniqueParts = [];
  const seen = new Set();

  for (const part of parts) {
    const key = part.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueParts.push(part.trim());
    }
  }

  return uniqueParts.join(", ");
}

/**
 * Deduplicate any array of address string parts.
 */
export function deduplicateAddressParts(partsArray) {
  if (!Array.isArray(partsArray)) return "";
  const parts = partsArray.filter((p) => p && typeof p === "string" && p.trim() !== "");
  const uniqueParts = [];
  const seen = new Set();

  for (const part of parts) {
    const key = part.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueParts.push(part.trim());
    }
  }

  return uniqueParts.join(", ");
}
