/**
 * Rule-based priority scoring for food listings.
 * Used to rank listings in NGO feed — no ML involved.
 *
 * Score factors:
 *   - Time until expiry (most urgent = highest score contribution)
 *   - Quantity of food available
 *   - Whether donor is verified
 *   - Distance from NGO (caller must provide distanceKm)
 */

const MAX_SCORE = 100;

/**
 * @param {Object} listing - Mongoose FoodListing document
 * @param {number} distanceKm - distance from requesting NGO to listing pickup
 * @returns {number} priority score 0-100 (higher = more urgent / relevant)
 */
export const computePriorityScore = (listing, distanceKm = 0) => {
  let score = 0;

  // 1. Time urgency — up to 50 points
  //    Listings expiring within 2 hours get max urgency points
  const now = Date.now();
  const expiresAt = new Date(listing.expiresAt).getTime();
  const hoursLeft = (expiresAt - now) / (1000 * 60 * 60);

  if (hoursLeft <= 0) {
    score += 0; // Already expired — should not appear, but safety net
  } else if (hoursLeft <= 2) {
    score += 50;
  } else if (hoursLeft <= 6) {
    score += 40;
  } else if (hoursLeft <= 12) {
    score += 30;
  } else if (hoursLeft <= 24) {
    score += 20;
  } else {
    score += 10;
  }

  // 2. Quantity — up to 20 points
  const qty = listing.quantity || 0;
  if (qty >= 100) score += 20;
  else if (qty >= 50) score += 15;
  else if (qty >= 20) score += 10;
  else if (qty >= 5) score += 5;
  else score += 2;

  // 3. Verified donor — 10 points bonus
  if (listing.donorId?.isEmailVerified) score += 10;

  // 4. Proximity — up to 20 points (inversely proportional to distance)
  if (distanceKm <= 1) score += 20;
  else if (distanceKm <= 3) score += 15;
  else if (distanceKm <= 5) score += 10;
  else if (distanceKm <= 10) score += 5;
  else score += 0;

  return Math.min(MAX_SCORE, Math.round(score));
};

/**
 * Compute distance in km between two [lat, lng] coordinate pairs
 * using the Haversine formula.
 */
export const haversineDistance = ([lat1, lon1], [lat2, lon2]) => {
  const R = 6371; // Earth radius km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const toRad = (deg) => (deg * Math.PI) / 180;
