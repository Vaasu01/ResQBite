import { Router } from "express";
import { listingController } from "../controllers/listingController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";
import { requireActive } from "../middlewares/authorize.js";
import { validate } from "../middlewares/validate.js";
import { uploadMultiple } from "../middlewares/upload.js";
import { parseFormDataJson } from "../middlewares/parseFormDataJson.js";
import {
  createListingSchema,
  updateListingSchema,
  updateListingStatusSchema,
} from "../validators/listingValidators.js";

const router = Router();

router.use(authenticate, requireActive);

// Browse listings — NGO, Volunteer, Admin
router.get("/", authorize("ngo", "volunteer", "admin"), listingController.getAll);

// Nearby listings for map
router.get("/nearby", authorize("ngo", "volunteer", "admin"), listingController.getNearby);

// Donor: my own listings
router.get("/mine", authorize("donor"), listingController.getMyListings);

// Analytics — admin and donor
router.get("/analytics", authorize("admin", "donor"), listingController.getAnalytics);

// Single listing — all authenticated active users
router.get("/:id", listingController.getById);

// Donor: create
router.post(
  "/",
  authorize("donor"),
  uploadMultiple("images", 3),
  parseFormDataJson("pickupAddress", "location", "allergens", "tags"),
  validate(createListingSchema),
  listingController.create
);

// Donor: update
router.put(
  "/:id",
  authorize("donor"),
  uploadMultiple("images", 3),
  parseFormDataJson("pickupAddress", "location", "allergens", "tags"),
  validate(updateListingSchema),
  listingController.update
);

router.patch(
  "/:id/status",
  authorize("donor", "admin"),
  validate(updateListingStatusSchema),
  listingController.updateStatus
);

router.delete("/:id", authorize("donor", "admin"), listingController.delete);

export default router;
