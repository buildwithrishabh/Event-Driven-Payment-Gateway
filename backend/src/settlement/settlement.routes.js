import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { createSettlement, getSettlements } from "./settlement.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", createSettlement);
router.get("/", getSettlements);

export default router;
