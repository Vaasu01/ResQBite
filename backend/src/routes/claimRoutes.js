import { Router } from "express";
import { claimController } from "../controllers/claimController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";
import { requireActive } from "../middlewares/authorize.js";
import { validate } from "../middlewares/validate.js";
import { uploadSingle } from "../middlewares/upload.js";
import {
  submitClaimSchema,
  confirmClaimSchema,
  rejectClaimSchema,
  assignVolunteerSchema,
  markDeliveredSchema,
  cancelClaimSchema,
} from "../validators/claimValidators.js";

const router = Router();

router.use(authenticate, requireActive);

// All authenticated active users can list/view their scoped claims
router.get("/", claimController.getAll);
router.get("/open-tasks", authorize("volunteer", "admin"), claimController.getOpenTasks);
router.get("/volunteer/stats", authorize("volunteer"), claimController.getVolunteerStats);
router.get("/ngo/impact", authorize("ngo"), claimController.getNgoImpact);
router.get("/analytics", authorize("admin"), claimController.getAnalytics);
// ⚠️ Must appear BEFORE /:id so Express does not treat "unrated-delivered" as an id param
router.get("/unrated-delivered", authorize("ngo"), claimController.getUnratedDelivered);
router.get("/:id", claimController.getById);

// NGO submits claim or payment flow
router.post("/initiate-payment", authorize("ngo"), claimController.initiatePayment);
router.post("/verify-payment", authorize("ngo"), claimController.verifyPayment);
router.post("/cancel-reservation", authorize("ngo"), claimController.cancelReservation);
router.post("/", authorize("ngo"), validate(submitClaimSchema), claimController.submit);


// Donor confirms / rejects
router.patch("/:id/confirm", authorize("donor"), validate(confirmClaimSchema), claimController.confirm);
router.patch("/:id/reject", authorize("donor"), validate(rejectClaimSchema), claimController.reject);

// Volunteer or NGO/Admin assigns volunteer
router.patch("/:id/assign", authorize("ngo", "admin"), validate(assignVolunteerSchema), claimController.assignVolunteer);
router.patch("/:id/self-assign", authorize("volunteer"), claimController.selfAssign);

// Live GPS Location & Fixed Trip Locking
router.patch("/:id/location", authorize("volunteer"), claimController.updateLocation);
router.post("/:id/lock-trip", authorize("volunteer", "ngo", "admin"), claimController.lockTrip);

// Volunteer updates delivery status
router.patch("/:id/pickup", authorize("volunteer"), claimController.markPickedUp);
router.post(
  "/:id/reject-pickup",
  authorize("volunteer"),
  uploadSingle("photo"),
  claimController.rejectPickup
);
router.patch(
  "/:id/deliver",
  authorize("volunteer"),
  uploadSingle("proof"),
  validate(markDeliveredSchema),
  claimController.markDelivered
);

// NGO final inspection
router.post("/:id/ngo-inspect", authorize("ngo"), claimController.ngoInspect);

// NGO rate volunteer
router.post("/:id/rate-volunteer", authorize("ngo"), claimController.rateVolunteer);

// NGO, Donor, or Admin cancels
router.patch("/:id/cancel", authorize("ngo", "donor", "admin"), validate(cancelClaimSchema), claimController.cancel);

// Resend OTP email (volunteer or NGO)
router.post("/:id/resend-otp", authorize("volunteer", "ngo"), claimController.resendOtp);

export default router;

