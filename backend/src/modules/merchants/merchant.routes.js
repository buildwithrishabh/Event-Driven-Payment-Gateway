import { Router } from "express";
import {
  getMerchantProfile,
  generateApiKey,
  revokeApiKey,
  updateWebhookUrl,
  updateBankAccount,
} from "./merchant.controller.js";
import { authenticate, authenticateJwt } from "../../middleware/auth.js";

const router = Router();

router.get("/me", authenticate, getMerchantProfile);
router.patch("/webhook", authenticateJwt, updateWebhookUrl);
router.patch("/me/bank-account", authenticateJwt, updateBankAccount);
router.post("/api-key", authenticateJwt, generateApiKey);
router.delete("/api-key", authenticateJwt, revokeApiKey);

export default router;
