import { mapService } from "../services/index.js";
import { successResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

export const mapController = {
  getListingsForMap: catchAsync(async (req, res) => {
    const { lat, lng, radius = 10, category, isVegetarian, isVegan } = req.query;
    const filters = {};
    if (category) filters.category = category;
    if (isVegetarian === "true") filters.isVegetarian = true;
    if (isVegan === "true") filters.isVegan = true;

    const listings = await mapService.getListingsForMap({
      lat,
      lng,
      radiusKm: parseFloat(radius),
      filters,
    });
    return successResponse(res, { data: listings });
  }),

  geocode: catchAsync(async (req, res) => {
    const { address } = req.query;
    const result = await mapService.geocodeAddress(address);
    return successResponse(res, { data: result });
  }),

  reverseGeocode: catchAsync(async (req, res) => {
    const { lat, lng } = req.query;
    const result = await mapService.reverseGeocode(lat, lng);
    return successResponse(res, { data: result });
  }),

  getDistance: catchAsync(async (req, res) => {
    const { fromLat, fromLng, toLat, toLng } = req.query;
    const result = mapService.getDistance(
      { lat: parseFloat(fromLat), lng: parseFloat(fromLng) },
      { lat: parseFloat(toLat), lng: parseFloat(toLng) }
    );
    return successResponse(res, { data: result });
  }),

  getNearbyVolunteers: catchAsync(async (req, res) => {
    const { lat, lng, radius = 5 } = req.query;
    const volunteers = await mapService.getNearbyVolunteers(lat, lng, parseFloat(radius));
    return successResponse(res, { data: volunteers });
  }),
};
