import { Router } from "express";
import { adminController } from "../controllers/adminController.js";
import { reportController } from "../controllers/reportController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate, authorize("admin"));

// Overview analytics & reports
router.get("/overview", adminController.getOverview);
router.get("/audit-logs", adminController.getAuditLogs);
router.get("/reports", adminController.getReports);
router.post("/reports/:id/cancel", reportController.cancelReport);
router.post("/reports/:id/suspend-user", reportController.suspendUserFromReport);

// User management
router.get("/users", adminController.getUsers);
router.get("/users/:id", adminController.getUserById);
router.get("/users/:id/bank-details", adminController.getUserBankDetails);
router.post("/users/:id/bank-details/permission", adminController.enableBankEditPermission);
router.get("/users/:id/bank-details/permission", adminController.getBankEditPermission);
router.put("/users/:id/bank-details", adminController.updateUserBankDetails);
router.patch("/users/:id/approve", adminController.approveUser);
router.patch("/users/:id/suspend", adminController.suspendUser);
router.patch("/users/:id/reject", adminController.rejectUser);
router.patch("/users/:id/reactivate", adminController.reactivateUser);
router.delete("/users/:id", adminController.deleteUser);

// Listing management (read-only — mutations via listing routes with admin role)
router.get("/listings", adminController.getAllListings);

// Suspensions & History
router.get("/suspensions", adminController.getSuspendedUsers);
router.get("/suspensions/:userId/history", adminController.getUserSuspensionHistory);

export default router;
