import { foodListingService } from "../services/index.js";
import { successResponse, paginatedResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

const getIpAddress = (req) => req.ip || req.socket?.remoteAddress;

export const listingController = {
  create: catchAsync(async (req, res) => {
    const files = req.files || [];
    const listing = await foodListingService.create(req.user._id, req.body, files, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, {
      statusCode: 201,
      message: "Food listing created successfully.",
      data: listing,
    });
  }),

  getAll: catchAsync(async (req, res) => {
    const { docs, total, page, limit } = await foodListingService.getAll(
      req.query,
      req.user.role,
      req.user._id
    );
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getById: catchAsync(async (req, res) => {
    const listing = await foodListingService.getById(req.params.id, req.user._id);
    return successResponse(res, { data: listing });
  }),

  getMyListings: catchAsync(async (req, res) => {
    const { docs, total } = await foodListingService.getByDonor(req.user._id, req.query);
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getNearby: catchAsync(async (req, res) => {
    const { lat, lng, radius = 10, ...filters } = req.query;
    if (!lat || !lng) {
      return res.status(400).json({ success: false, message: "lat and lng are required." });
    }
    const listings = await foodListingService.getNearby(
      [parseFloat(lng), parseFloat(lat)],
      parseFloat(radius),
      filters
    );
    return successResponse(res, { data: listings });
  }),

  update: catchAsync(async (req, res) => {
    const files = req.files || [];
    const updated = await foodListingService.update(
      req.params.id,
      req.user._id,
      req.body,
      files,
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Listing updated.", data: updated });
  }),

  updateStatus: catchAsync(async (req, res) => {
    const { status } = req.body;
    const updated = await foodListingService.updateStatus(
      req.params.id,
      req.user._id,
      req.user.role,
      status,
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Listing status updated.", data: updated });
  }),

  delete: catchAsync(async (req, res) => {
    await foodListingService.delete(req.params.id, req.user._id, req.user.role, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "Listing deleted." });
  }),

  getAnalytics: catchAsync(async (req, res) => {
    const data = await foodListingService.getAnalytics();
    return successResponse(res, { data });
  }),
};
