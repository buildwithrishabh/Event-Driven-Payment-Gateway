import { Router } from "express";
import {
  getMerchantProfile,
  generateApiKey,
  revokeApiKey,
} from "./merchant.controller.js";
import { authenticate, authenticateJwt } from "../../middleware/auth.js";

const router = Router();

router.get("/me", authenticate, getMerchantProfile);
router.post("/api-key", authenticateJwt, generateApiKey);
router.delete("/api-key", authenticateJwt, revokeApiKey);

export default router;
