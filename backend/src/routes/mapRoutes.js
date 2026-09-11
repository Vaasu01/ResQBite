import { Router } from "express";
import { mapController } from "../controllers/mapController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { requireActive } from "../middlewares/authorize.js";

const router = Router();

// Public geocode & reverse-geocode endpoints (used during registration & public maps)
router.get("/geocode", mapController.geocode);
router.get("/reverse-geocode", mapController.reverseGeocode);

// Protected routes requiring authentication & active account
router.use(authenticate, requireActive);

router.get("/listings", mapController.getListingsForMap);
router.get("/distance", mapController.getDistance);
router.get("/volunteers/nearby", mapController.getNearbyVolunteers);

export default router;
