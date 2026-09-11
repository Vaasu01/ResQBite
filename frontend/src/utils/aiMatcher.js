import { calculateRoadDistanceKm } from "./distanceUtils.js";

/**
 * Calculates AI Match Score & Urgency for an NGO viewing a Food Listing.
 * Factors evaluated:
 * 1. Distance (35% weight)
 * 2. Expiry Urgency (35% weight)
 * 3. Quantity vs NGO Capacity (30% weight)
 */
export function calculateNgoMatchScore(listing, ngoCoords = null, ngoCapacity = 30) {
  if (!listing) return { matchPercentage: 70, urgencyScore: 50, isUrgent: false, priorityTag: "Matched" };

  // 1. Distance Score (35%)
  let distKm = listing.distanceKm;
  if (distKm === undefined && ngoCoords && listing.pickupAddress?.coordinates) {
    const coords = listing.pickupAddress.coordinates;
    distKm = calculateRoadDistanceKm(ngoCoords.lat, ngoCoords.lng, coords[1], coords[0]);
  }
  
  let distanceScore = 75; // default fallback
  if (distKm !== undefined && distKm !== null) {
    if (distKm <= 2) distanceScore = 100;
    else if (distKm <= 5) distanceScore = 88;
    else if (distKm <= 10) distanceScore = 72;
    else if (distKm <= 15) distanceScore = 58;
    else distanceScore = Math.max(25, Math.round(100 - distKm * 4));
  }

  // 2. Expiry Urgency Score (35%)
  let urgencyScore = 50;
  let hoursLeft = 24;
  if (listing.expiresAt) {
    const diffMs = new Date(listing.expiresAt).getTime() - Date.now();
    hoursLeft = diffMs / (1000 * 60 * 60);

    if (hoursLeft <= 0) urgencyScore = 0;
    else if (hoursLeft <= 1) urgencyScore = 100;
    else if (hoursLeft <= 2) urgencyScore = 95;
    else if (hoursLeft <= 4) urgencyScore = 85;
    else if (hoursLeft <= 8) urgencyScore = 70;
    else if (hoursLeft <= 16) urgencyScore = 55;
    else urgencyScore = 40;
  }

  // 3. Capacity vs Quantity Score (30%)
  const rawQty = Number(listing.quantity) || 10;
  const unit = listing.quantityUnit || "portions";
  let portions = rawQty;
  if (unit === "kg" || unit === "litres") portions = rawQty * 4;
  else if (unit === "bags") portions = rawQty * 10;

  const capacityRatio = portions / (ngoCapacity || 30);
  let capacityScore = 70;
  if (capacityRatio >= 0.5 && capacityRatio <= 1.5) capacityScore = 98;
  else if (capacityRatio >= 0.3 && capacityRatio <= 2.0) capacityScore = 85;
  else if (capacityRatio >= 0.1 && capacityRatio <= 3.0) capacityScore = 70;
  else capacityScore = 55;

  // Weighted Combination
  const rawScore = (0.35 * distanceScore) + (0.35 * urgencyScore) + (0.30 * capacityScore);
  const matchPercentage = Math.min(99, Math.max(55, Math.round(rawScore)));

  // Priority Tag Identification
  const isUrgent = hoursLeft > 0 && hoursLeft <= 2.5;
  let priorityTag = "Matched";
  if (isUrgent) priorityTag = "Urgent";
  else if (matchPercentage >= 85) priorityTag = "High Match";
  else if (matchPercentage >= 70) priorityTag = "Good Match";

  return {
    matchPercentage,
    urgencyScore,
    isUrgent,
    priorityTag,
    distKm,
    hoursLeft,
  };
}

/**
 * Calculates AI Match Score & Urgency for a Volunteer viewing a Task / Delivery.
 * Factors evaluated:
 * 1. Trip Distance (40% weight)
 * 2. Expiry Urgency (40% weight)
 * 3. Food Quantity Size (20% weight)
 */
export function calculateVolunteerMatchScore(task, volCoords = null) {
  if (!task) return { matchPercentage: 70, isUrgent: false, priorityTag: "Matched" };

  let distKm = task.distanceKm;
  if (distKm === undefined && volCoords && task.pickupAddress?.coordinates) {
    const coords = task.pickupAddress.coordinates;
    distKm = calculateRoadDistanceKm(volCoords.lat, volCoords.lng, coords[1], coords[0]);
  }

  let distanceScore = 75;
  if (distKm !== undefined && distKm !== null) {
    if (distKm <= 3) distanceScore = 100;
    else if (distKm <= 7) distanceScore = 85;
    else if (distKm <= 12) distanceScore = 70;
    else distanceScore = Math.max(30, Math.round(100 - distKm * 3.5));
  }

  const expiresAt = task.expiresAt || task.listingId?.expiresAt;
  let urgencyScore = 50;
  let hoursLeft = 24;
  if (expiresAt) {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    hoursLeft = diffMs / (1000 * 60 * 60);

    if (hoursLeft <= 0) urgencyScore = 0;
    else if (hoursLeft <= 1.5) urgencyScore = 100;
    else if (hoursLeft <= 3) urgencyScore = 90;
    else if (hoursLeft <= 6) urgencyScore = 75;
    else urgencyScore = 50;
  }

  const qty = Number(task.quantity || task.listingId?.quantity) || 10;
  let qtyScore = 80;
  if (qty <= 15) qtyScore = 100;
  else if (qty <= 30) qtyScore = 85;
  else qtyScore = 70;

  const rawScore = (0.40 * distanceScore) + (0.40 * urgencyScore) + (0.20 * qtyScore);
  const matchPercentage = Math.min(99, Math.max(55, Math.round(rawScore)));

  const isUrgent = hoursLeft > 0 && hoursLeft <= 2.5;
  let priorityTag = "Matched";
  if (isUrgent) priorityTag = "Urgent";
  else if (matchPercentage >= 85) priorityTag = "High Priority";

  return {
    matchPercentage,
    urgencyScore,
    isUrgent,
    priorityTag,
    distKm,
    hoursLeft,
  };
}
