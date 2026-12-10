import { Router } from "express";
import { requireAdmin } from "../../middleware/adminAuth.js";
import {
  listMerchants,
  updateMerchantKyc,
  updateMerchantStatus,
  getPlatformRevenue,
} from "./admin.controller.js";

const router = Router();

router.use(requireAdmin);

router.get("/merchants", listMerchants);
router.patch("/merchants/:id/kyc", updateMerchantKyc);
router.patch("/merchants/:id/status", updateMerchantStatus);
router.get("/revenue", getPlatformRevenue);

export default router;
