import { Router } from "express";
import { walletController } from "../../controllers/walletController.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";

const router = Router();

// Protect all routes — only volunteers can access their wallet
router.use(authenticate);
router.use(authorize("volunteer"));

router.get("/summary", walletController.getSummary);
router.get("/transactions", walletController.getTransactions);
router.put("/payout-details", walletController.updatePayoutDetails);
router.post("/withdraw", walletController.requestPayout);

export default router;
