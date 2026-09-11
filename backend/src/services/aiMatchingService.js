import { logger } from "../utils/logger.js";

/**
 * Calculates road/Haversine distance between two coordinates in km
 */
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

/**
 * Multi-factor AI Matching Engine for NGO Food Listings
 * Evaluates:
 * 1. Distance (35% weight)
 * 2. Expiry Time Urgency (35% weight)
 * 3. Quantity vs NGO Capacity (30% weight)
 */
export function calculateNgoListingMatch(listing, ngoUser) {
  if (!listing) return { matchPercentage: 70, isUrgent: false, priorityTag: "Matched" };

  let distKm = listing.distanceKm;
  if (distKm === undefined && ngoUser?.location?.coordinates && listing.pickupAddress?.coordinates) {
    const ngoCoords = ngoUser.location.coordinates;
    const listingCoords = listing.pickupAddress.coordinates;
    distKm = calculateDistanceKm(ngoCoords[1], ngoCoords[0], listingCoords[1], listingCoords[0]);
  }

  // 1. Distance Score (0 - 100)
  let distanceScore = 75;
  if (distKm !== null && distKm !== undefined) {
    if (distKm <= 2) distanceScore = 100;
    else if (distKm <= 5) distanceScore = 88;
    else if (distKm <= 10) distanceScore = 72;
    else if (distKm <= 15) distanceScore = 58;
    else distanceScore = Math.max(20, Math.round(100 - distKm * 4));
  }

  // 2. Expiry Urgency Score (0 - 100)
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

  // 3. Capacity & Quantity Score (0 - 100)
  const rawQty = Number(listing.quantity) || 10;
  const unit = listing.quantityUnit || "portions";
  let portions = rawQty;
  if (unit === "kg" || unit === "litres") portions = rawQty * 4;
  else if (unit === "bags") portions = rawQty * 10;

  const ngoCapacity = ngoUser?.beneficiaryCapacity || 30;
  const capacityRatio = portions / ngoCapacity;
  let capacityScore = 70;
  if (capacityRatio >= 0.5 && capacityRatio <= 1.5) capacityScore = 98;
  else if (capacityRatio >= 0.3 && capacityRatio <= 2.0) capacityScore = 85;
  else capacityScore = 60;

  // Composite Match Score
  const rawScore = 0.35 * distanceScore + 0.35 * urgencyScore + 0.30 * capacityScore;
  const matchPercentage = Math.min(99, Math.max(55, Math.round(rawScore)));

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
    hoursLeft: Number(hoursLeft.toFixed(1)),
  };
}

/**
 * Optional Gemini API enhancement call for AI verification
 */
export async function getGeminiMatchInsights(listingTitle, distanceKm, hoursLeft) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const prompt = `Assess match urgency for food listing "${listingTitle}" located ${distanceKm || "nearby"} km away, expiring in ${hoursLeft || 5} hours. Return brief JSON: {"tag": "Urgent"|"High Match"|"Good Match", "score": 85-99}`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) {
      return JSON.parse(text.replace(/```json|```/g, "").trim());
    }
  } catch (err) {
    logger.warn("Gemini API call skipped, fallback to algorithm:", err.message);
  }
  return null;
}
