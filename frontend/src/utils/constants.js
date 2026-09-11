/**
 * Shared application constants.
 * Import from here instead of hardcoding values across the codebase.
 */

// Default map center — Mysuru, Karnataka (used when user location is unavailable)
export const DEFAULT_MAP_CENTER = { lat: 12.2958, lng: 76.6394 };

// Volunteer stipend formula constants (₹25 base + ₹4 per km)
export const STIPEND_BASE   = 25;
export const STIPEND_PER_KM = 4;

// Default NGO beneficiary capacity fallback (used only for old DB records without capacity set)
export const DEFAULT_NGO_CAPACITY = 60;

// Role display labels
export const ROLE_LABELS = {
  ngo:       "Recipient",
  volunteer: "Delivery Agent",
  donor:     "Donor",
  admin:     "Admin",
};
