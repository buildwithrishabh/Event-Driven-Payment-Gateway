import { Router } from "express";
import {
  createPayment,
  getPayment,
  getPaymentById,
  verifyPayment,
} from "./payment.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { idempotency } from "../../middleware/idempotency.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  createPaymentSchema,
  verifyPaymentSchema,
  getPaymentByIdSchema,
  listPaymentsQuerySchema,
} from "../../validations/index.js";

const router = Router();

// Require authentication AND validation on routes
router.get("/", authenticate, validate(listPaymentsQuerySchema), getPayment);
router.post(
  "/",
  authenticate,
  validate(createPaymentSchema),
  idempotency(),
  createPayment,
);
router.post("/verify", authenticate, validate(verifyPaymentSchema), verifyPayment);
router.get("/:id", authenticate, validate(getPaymentByIdSchema), getPaymentById);

export default router;