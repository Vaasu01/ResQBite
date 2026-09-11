import { claimService } from "../services/index.js";
import { successResponse, paginatedResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

const getIpAddress = (req) => req.ip || req.socket?.remoteAddress;

export const claimController = {
  submit: catchAsync(async (req, res) => {
    const claim = await claimService.submit(req.user._id, req.body, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, {
      statusCode: 201,
      message: "Claim submitted successfully. Awaiting donor confirmation.",
      data: claim,
    });
  }),

  initiatePayment: catchAsync(async (req, res) => {
    const result = await claimService.initiateClaimPayment(req.user._id, req.body, { email: req.user.email });
    return successResponse(res, {
      message: result.requiresPayment
        ? "Razorpay order created successfully."
        : "Free item ready for direct claim.",
      data: result,
    });
  }),

  verifyPayment: catchAsync(async (req, res) => {
    const claim = await claimService.verifyClaimPayment(req.user._id, req.body, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, {
      statusCode: 201,
      message: "Payment verified and claim submitted successfully.",
      data: claim,
    });
  }),

  cancelReservation: catchAsync(async (req, res) => {
    const orderId = req.body.orderId || req.body.razorpayOrderId || null;
    await claimService.cancelPaymentReservation(req.user._id, req.body.listingId, orderId);
    return successResponse(res, {
      message: "Payment reservation cancelled.",
    });
  }),


  getAll: catchAsync(async (req, res) => {
    const { docs, total } = await claimService.getAll(
      req.user._id,
      req.user.role,
      req.query
    );
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getById: catchAsync(async (req, res) => {
    const claim = await claimService.getById(req.params.id, req.user._id, req.user.role);
    return successResponse(res, { data: claim });
  }),

  confirm: catchAsync(async (req, res) => {
    const updated = await claimService.confirm(
      req.params.id,
      req.user._id,
      req.body.donorNote,
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Claim confirmed.", data: updated });
  }),

  reject: catchAsync(async (req, res) => {
    const updated = await claimService.reject(
      req.params.id,
      req.user._id,
      req.body.donorNote,
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Claim rejected.", data: updated });
  }),

  assignVolunteer: catchAsync(async (req, res) => {
    const { volunteerId, initialLocation, totalTripDistance, stipendAmount } = req.body;
    const updated = await claimService.assignVolunteer(
      req.params.id,
      volunteerId,
      req.user._id,
      req.user.role,
      { ipAddress: getIpAddress(req), initialLocation, totalTripDistance, stipendAmount }
    );
    return successResponse(res, { message: "Volunteer assigned.", data: updated });
  }),

  selfAssign: catchAsync(async (req, res) => {
    // Volunteer self-assigns
    const { initialLocation, totalTripDistance, stipendAmount } = req.body;
    const updated = await claimService.assignVolunteer(
      req.params.id,
      req.user._id,
      req.user._id,
      "volunteer",
      { ipAddress: getIpAddress(req), initialLocation, totalTripDistance, stipendAmount }
    );
    return successResponse(res, { message: "You have been assigned to this task.", data: updated });
  }),

  updateLocation: catchAsync(async (req, res) => {
    const { lat, lng, heading } = req.body;
    const updated = await claimService.updateVolunteerLocation(req.params.id, req.user._id, { lat, lng, heading });
    return successResponse(res, { message: "Location updated.", data: updated });
  }),

  lockTrip: catchAsync(async (req, res) => {
    const { totalTripDistance, stipendAmount, initialLocation } = req.body;
    const updated = await claimService.saveFixedTripCalculation(req.params.id, {
      totalTripDistance,
      stipendAmount,
      initialLocation,
    });
    return successResponse(res, { message: "Trip calculation locked.", data: updated });
  }),

  markPickedUp: catchAsync(async (req, res) => {
    const updated = await claimService.markPickedUp(req.params.id, req.user._id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "Marked as picked up.", data: updated });
  }),

  markDelivered: catchAsync(async (req, res) => {
    const proofFile = req.file || null;
    const updated = await claimService.markDelivered(
      req.params.id,
      req.user._id,
      {
        actualBeneficiaries: req.body.actualBeneficiaries,
        volunteerNote: req.body.volunteerNote,
        proofFile,
      },
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Delivery confirmed. Thank you!", data: updated });
  }),

  cancel: catchAsync(async (req, res) => {
    const updated = await claimService.cancel(
      req.params.id,
      req.user._id,
      req.user.role,
      req.body.note,
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Claim cancelled.", data: updated });
  }),

  getOpenTasks: catchAsync(async (req, res) => {
    const { lat, lng, radius = 18 } = req.query;
    if (!lat || !lng) {
      return res.status(400).json({ success: false, message: "lat and lng are required." });
    }
    const tasks = await claimService.getOpenTasks(
      [parseFloat(lng), parseFloat(lat)],
      parseFloat(radius)
    );
    return successResponse(res, { data: tasks });
  }),

  getVolunteerStats: catchAsync(async (req, res) => {
    const stats = await claimService.getVolunteerStats(req.user._id);
    return successResponse(res, { data: stats });
  }),

  getNgoImpact: catchAsync(async (req, res) => {
    const stats = await claimService.getNgoImpact(req.user._id);
    return successResponse(res, { data: stats });
  }),

  getAnalytics: catchAsync(async (req, res) => {
    const data = await claimService.getAnalytics();
    return successResponse(res, { data });
  }),

  rejectPickup: catchAsync(async (req, res) => {
    const photoFile = req.file || null;
    const updated = await claimService.rejectPickup(
      req.params.id,
      req.user._id,
      {
        reason: req.body.reason,
        comments: req.body.comments,
        rejectionOtp: req.body.rejectionOtp,
        photoFile,
      },
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "Pickup rejection recorded and verified.", data: updated });
  }),

  ngoInspect: catchAsync(async (req, res) => {
    const updated = await claimService.ngoInspect(
      req.params.id,
      req.user._id,
      {
        decision: req.body.decision,
        reason: req.body.reason,
        comments: req.body.comments,
        rejectionOtp: req.body.rejectionOtp,
      },
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, { message: "NGO final inspection recorded.", data: updated });
  }),

  getUnratedDelivered: catchAsync(async (req, res) => {
    const claim = await claimService.getUnratedDelivered(req.user._id);
    return successResponse(res, { data: claim });
  }),

  rateVolunteer: catchAsync(async (req, res) => {
    const updated = await claimService.rateVolunteer(
      req.params.id,
      req.user._id,
      {
        rating: req.body.rating,
        feedback: req.body.feedback,
      }
    );
    return successResponse(res, { message: "Thank you for rating the volunteer driver!", data: updated });
  }),

  // ─── Resend OTP email ─────────────────────────────────────────────────────────
  resendOtp: catchAsync(async (req, res) => {
    const { type } = req.body; // "pickup" | "delivery" | "delivery_rejection"
    await claimService.resendOtpEmail(req.params.id, req.user._id, req.user.role, type, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "OTP resent successfully." });
  }),
};
