import {
  requestSettlement,
  listMerchantSettlements,
} from "./settlement.service.js";

export async function createSettlement(req, res, next) {
  try {
    const { amount } = req.body || {};
    if (amount !== undefined && (!Number.isFinite(Number(amount)) || Number(amount) < 100)) {
      return res.status(400).json({
        error: "amount must be a number of at least 100 paise (INR 1.00)",
      });
    }

    const settlement = await requestSettlement({
      merchantId: req.merchant._id,
      amount: amount !== undefined ? Math.round(Number(amount)) : undefined,
    });

    return res.status(201).json({
      message: "Settlement requested",
      settlement,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
}

export async function getSettlements(req, res, next) {
  try {
    const { page, limit } = req.query;
    const result = await listMerchantSettlements(req.merchant._id, {
      page,
      limit,
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
