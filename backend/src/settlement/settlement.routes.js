import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { idempotency } from "../middleware/idempotency.js";
import { createSettlement, getSettlements } from "./settlement.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", idempotency({ required: false }), createSettlement);
router.get("/", getSettlements);

export default router;
