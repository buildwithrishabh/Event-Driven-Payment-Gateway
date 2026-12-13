import { Router } from "express";
import { requireAdmin } from "../../middleware/adminAuth.js";
import {
  listMerchants,
  updateMerchantKyc,
  updateMerchantStatus,
  updateMerchantCommission,
  getPlatformRevenue,
  listSettlements,
  approveSettlement,
  failSettlement,
  getPlatformOverview,
  listOutboxEvents,
  retryOutboxEvent,
  getQueueHealth,
  listAuditLogs,
} from "./admin.controller.js";

const router = Router();

router.use(requireAdmin);

// Merchants & KYC
router.get("/merchants", listMerchants);
router.patch("/merchants/:id/kyc", updateMerchantKyc);
router.patch("/merchants/:id/status", updateMerchantStatus);
router.patch("/merchants/:id/commission", updateMerchantCommission);

// Settlements
router.get("/settlements", listSettlements);
router.post("/settlements/:id/approve", approveSettlement);
router.post("/settlements/:id/fail", failSettlement);

// Platform Ops & Audit
router.get("/revenue", getPlatformRevenue);
router.get("/overview", getPlatformOverview);
router.get("/outbox", listOutboxEvents);
router.post("/outbox/:id/retry", retryOutboxEvent);
router.get("/queues", getQueueHealth);
router.get("/audit-logs", listAuditLogs);

export default router;
