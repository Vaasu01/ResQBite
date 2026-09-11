import { reportService } from "../services/reportService.js";
import { catchAsync } from "../utils/catchAsync.js";
import { successResponse } from "../utils/apiResponse.js";

function getIpAddress(req) {
  return (
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    ""
  );
}

export const reportController = {
  createReport: catchAsync(async (req, res) => {
    const report = await reportService.createReport(req.user, {
      claimId: req.body.claimId,
      reason: req.body.reason,
    });
    return successResponse(res, {
      statusCode: 201,
      message: "Report submitted successfully. Thank you for reporting.",
      data: report,
    });
  }),

  getAllReports: catchAsync(async (req, res) => {
    const result = await reportService.getAllReports(req.query);
    return res.status(200).json({
      success: true,
      message: "Reports fetched successfully",
      data: result.data,
      meta: result.meta,
    });
  }),

  suspendUserFromReport: catchAsync(async (req, res) => {
    const result = await reportService.suspendUserFromReport(
      req.user._id,
      req.params.id,
      {
        suspendedUntil: req.body.suspendedUntil,
        actionNote: req.body.actionNote,
      },
      { ipAddress: getIpAddress(req) }
    );
    return successResponse(res, {
      message: "User suspended and report resolved successfully.",
      data: result,
    });
  }),

  cancelReport: catchAsync(async (req, res) => {
    const result = await reportService.cancelReport(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, {
      message: "Report cancelled successfully.",
      data: result,
    });
  }),
};
