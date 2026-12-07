import express from "express";
import merchantsRoutes from "../../src/modules/merchants/merchant.routes.js";
import paymentRoutes from "../../src/modules/payments/payment.routes.js";
import ledgerRoutes from "../../src/modules/ledger/ledger.routes.js";
import webhookRoutes from "../../src/modules/webhooks/webhook.routes.js";
import checkoutRoutes from "../../src/modules/checkout/checkout.routes.js";
import refundRoutes from "../../src/modules/refunds/refund.routes.js";
import {
  notFoundHandler,
  errorHandler,
} from "../../src/middleware/error.middleware.js";

/**
 * Builds an isolated Express app with the real route wiring, rawBody capture,
 * validation, idempotency, auth, and error handlers, without calling startServer().
 */
export function createTestApp() {
  const app = express();

  app.use(
    express.json({
      verify: (req, res, buf) => {
        req.rawBody = buf.toString("utf8");
      },
    }),
  );

  app.use("/v1/merchants", merchantsRoutes);
  app.use("/v1/payments", paymentRoutes);
  app.use("/v1/ledger", ledgerRoutes);
  app.use("/v1/webhooks", webhookRoutes);
  app.use("/v1/checkout", checkoutRoutes);
  app.use("/v1/refunds", refundRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
