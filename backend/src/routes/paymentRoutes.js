import { Router } from "express";
import { paymentController } from "../controllers/paymentController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

// Public webhook route (verified via signature)
router.post("/webhook", paymentController.handleWebhook);

// Authenticated routes
router.use(authenticate);

// Donor earnings summary and history
router.get("/donor-earnings", authorize("donor"), paymentController.getDonorEarnings);

// Admin settlement queue & manual payout marker
router.get("/admin/settlement-queue", authorize("admin"), paymentController.getAdminSettlementQueue);
router.post("/admin/settlements/:claimId/settle", authorize("admin"), paymentController.settleDonorClaim);

export default router;
