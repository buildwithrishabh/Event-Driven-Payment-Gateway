import { Router } from "express";
import {
  createRefund,
  getRefund,
  listPaymentRefunds,
  listRefunds,
} from "./refund.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { idempotency } from "../../middleware/idempotency.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  createRefundSchema,
  getRefundByIdSchema,
  listPaymentRefundsSchema,
  listRefundsQuerySchema,
} from "../../validations/index.js";

const router = Router();

// List all refunds with pagination & search
router.get("/", authenticate, validate(listRefundsQuerySchema), listRefunds);

// Create Refund (Requires Auth & Idempotency Header)
router.post(
  "/",
  authenticate,
  validate(createRefundSchema),
  idempotency(),
  createRefund,
);

// Get all refunds for a specific payment (must come before /:id)
router.get(
  "/payment/:paymentId",
  authenticate,
  validate(listPaymentRefundsSchema),
  listPaymentRefunds,
);

// Get single refund by ID
router.get("/:id", authenticate, validate(getRefundByIdSchema), getRefund);

export default router;
