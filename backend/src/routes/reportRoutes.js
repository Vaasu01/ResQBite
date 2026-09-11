import { Router } from "express";
import { reportController } from "../controllers/reportController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize, requireActive } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate, requireActive);

// Volunteer, NGO, or Donor files report
router.post("/", authorize("volunteer", "ngo", "donor"), reportController.createReport);

// Admin lists reports & suspends reported user
router.get("/", authorize("admin"), reportController.getAllReports);
router.post("/:id/suspend-user", authorize("admin"), reportController.suspendUserFromReport);
// Keep alias route for backward compatibility
router.post("/:id/suspend-ngo", authorize("admin"), reportController.suspendUserFromReport);
router.post("/:id/cancel", authorize("admin"), reportController.cancelReport);

export default router;
